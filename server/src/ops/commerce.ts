import { type Db, many, one } from '../db/pool.js';

/**
 * E-commerce calculations. Placed orders, delivered sales, collected cash and estimated contribution are
 * different numbers and are always reported separately. Platform-reported ad conversions are never mixed
 * with store orders, and ROAS is never presented as profit.
 */
export interface Range { from: string; to: string }
const r1 = (n: number | null) => (n === null || !Number.isFinite(n) ? null : Math.round(n * 10) / 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const pctOf = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);

export async function orderFunnel(db: Db, p: Range) {
  const r = await one(db, `
    SELECT count(*)::int AS placed, coalesce(sum(total),0)::float AS placed_value,
      count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int AS confirmed,
      count(*) FILTER (WHERE status = 'new')::int AS awaiting_confirmation,
      count(*) FILTER (WHERE status = 'new' AND ordered_at < now() - interval '48 hours')::int AS unconfirmed_over_48h,
      count(*) FILTER (WHERE shipped_at IS NOT NULL)::int AS shipped,
      count(*) FILTER (WHERE status = 'delivered')::int AS delivered, coalesce(sum(total) FILTER (WHERE status = 'delivered'),0)::float AS delivered_value,
      count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled, coalesce(sum(total) FILTER (WHERE status = 'cancelled'),0)::float AS cancelled_value,
      count(*) FILTER (WHERE status = 'returned')::int AS returned, coalesce(sum(total) FILTER (WHERE status = 'returned'),0)::float AS returned_value,
      count(*) FILTER (WHERE status IN ('confirmed','preparing','shipped'))::int AS in_progress,
      coalesce(sum(refund_amount) FILTER (WHERE status = 'returned'),0)::float AS refunds, -- refunds of cancelled prepaid orders are not a cost
      coalesce(sum(total) FILTER (WHERE payment_status = 'paid'),0)::float AS collected,
      coalesce(sum(total) FILTER (WHERE status = 'delivered' AND payment_status IN ('unpaid','pending_collection','collected')),0)::float AS outstanding
    FROM orders WHERE ordered_at::date BETWEEN $1 AND $2`, [p.from, p.to]);
  const closed = r.delivered + r.returned + r.cancelled;
  return { ...r,
    avgOrderValue: r.placed ? r2(r.placed_value / r.placed) : null,
    cancellationRatePct: pctOf(r.cancelled, r.placed),
    deliveryRatePct: pctOf(r.delivered, r.delivered + r.returned),
    returnRatePct: pctOf(r.returned, r.delivered + r.returned),
    closedOrders: closed };
}

/** Delivery performance per provider and per provider × region, including failed and late shipments. */
export async function deliveryPerformance(db: Db, p: Range) {
  const q = (group: string) => many(db, `
    SELECT dp.id AS provider_id, dp.name AS provider, ${group === 'region' ? 's.region' : 'NULL::text'} AS region,
      count(*)::int AS shipments, count(*) FILTER (WHERE s.status = 'delivered')::int AS delivered,
      count(*) FILTER (WHERE s.status IN ('failed','returned'))::int AS failed,
      count(*) FILTER (WHERE s.status = 'in_transit')::int AS in_transit,
      count(*) FILTER (WHERE (s.status = 'delivered' AND s.delivered_at::date > s.expected_at) OR (s.status = 'in_transit' AND s.expected_at < current_date))::int AS late,
      round(avg(EXTRACT(epoch FROM s.delivered_at - s.shipped_at) / 86400) FILTER (WHERE s.status = 'delivered')::numeric, 1)::float AS avg_days,
      coalesce(sum(s.shipping_cost),0)::float AS shipping_cost,
      round((count(*) FILTER (WHERE s.status IN ('failed','returned'))::numeric / nullif(count(*) FILTER (WHERE s.status IN ('delivered','failed','returned')),0) * 100), 1)::float AS failure_rate_pct
    FROM shipments s JOIN delivery_providers dp ON dp.id = s.provider_id
    WHERE s.shipped_at::date BETWEEN $1 AND $2
    GROUP BY dp.id, dp.name ${group === 'region' ? ', s.region' : ''} ORDER BY shipments DESC`, [p.from, p.to]);
  const [byProvider, byRegion, overall] = await Promise.all([q('provider'), q('region'), one(db, `
    SELECT round((count(*) FILTER (WHERE status IN ('failed','returned'))::numeric / nullif(count(*) FILTER (WHERE status IN ('delivered','failed','returned')),0) * 100), 1)::float AS failure_rate_pct,
           count(*)::int AS shipments FROM shipments WHERE shipped_at::date BETWEEN $1 AND $2`, [p.from, p.to])]);
  return { byProvider, byRegion, overall };
}

/**
 * COD reconciliation: delivered COD shipments versus what the courier says it collected, what it settled
 * and what actually arrived. Amounts are listed per shipment so a person can check them.
 */
export async function codReconciliation(db: Db) {
  const [summary, outstanding, shortCollected, settlements, byProvider] = await Promise.all([
    one(db, `SELECT count(*)::int AS delivered_cod, coalesce(sum(s.cod_expected),0)::float AS expected,
        coalesce(sum(s.cod_collected),0)::float AS collected_by_courier,
        coalesce(sum(s.cod_collected) FILTER (WHERE st.status = 'reconciled'),0)::float AS settled_and_received,
        coalesce(sum(s.cod_expected) FILTER (WHERE s.settlement_id IS NULL),0)::float AS not_settled,
        count(*) FILTER (WHERE s.settlement_id IS NULL AND s.delivered_at < now() - (dp.settlement_days || ' days')::interval)::int AS overdue_shipments,
        coalesce(sum(s.cod_expected) FILTER (WHERE s.settlement_id IS NULL AND s.delivered_at < now() - (dp.settlement_days || ' days')::interval),0)::float AS overdue_amount
      FROM shipments s JOIN orders o ON o.id = s.order_id JOIN delivery_providers dp ON dp.id = s.provider_id LEFT JOIN cod_settlements st ON st.id = s.settlement_id
     WHERE s.status = 'delivered' AND o.payment_method = 'cod'`),
    many(db, `SELECT s.id AS shipment_id, o.id AS order_id, o.external_ref, s.tracking_number, dp.id AS provider_id, dp.name AS provider, s.region, s.delivered_at, s.cod_expected::float AS expected, s.cod_collected::float AS collected,
        (current_date - s.delivered_at::date) AS days_since_delivery, dp.settlement_days, (s.delivered_at < now() - (dp.settlement_days || ' days')::interval) AS overdue, c.name AS customer
      FROM shipments s JOIN orders o ON o.id = s.order_id JOIN delivery_providers dp ON dp.id = s.provider_id LEFT JOIN customers c ON c.id = o.customer_id
     WHERE s.status = 'delivered' AND o.payment_method = 'cod' AND s.settlement_id IS NULL ORDER BY s.delivered_at`),
    many(db, `SELECT s.id AS shipment_id, o.external_ref, dp.name AS provider, s.cod_expected::float AS expected, s.cod_collected::float AS collected, (s.cod_expected - s.cod_collected)::float AS gap
      FROM shipments s JOIN orders o ON o.id = s.order_id JOIN delivery_providers dp ON dp.id = s.provider_id
     WHERE s.status = 'delivered' AND o.payment_method = 'cod' AND s.cod_collected IS NOT NULL AND s.cod_collected < s.cod_expected - 0.01`),
    many(db, `SELECT st.*, st.amount_reported::float AS amount_reported, st.amount_received::float AS amount_received, st.fees::float AS fees, dp.name AS provider,
        (SELECT count(*)::int FROM shipments x WHERE x.settlement_id = st.id) AS shipments,
        (SELECT coalesce(sum(coalesce(x.cod_collected, x.cod_expected)),0)::float FROM shipments x WHERE x.settlement_id = st.id) AS shipments_total
      FROM cod_settlements st JOIN delivery_providers dp ON dp.id = st.provider_id ORDER BY st.settled_at DESC LIMIT 100`),
    many(db, `SELECT dp.id, dp.name, dp.settlement_days, count(s.*) FILTER (WHERE s.settlement_id IS NULL)::int AS unsettled, coalesce(sum(s.cod_expected) FILTER (WHERE s.settlement_id IS NULL),0)::float AS unsettled_amount,
        max(st.settled_at) AS last_settlement
      FROM delivery_providers dp LEFT JOIN shipments s ON s.provider_id = dp.id AND s.status = 'delivered' AND s.cod_expected > 0 LEFT JOIN cod_settlements st ON st.provider_id = dp.id
     GROUP BY dp.id ORDER BY unsettled_amount DESC`),
  ]);
  const discrepancies = settlements.filter((s) => s.status === 'discrepancy' || (s.amount_received !== null && Math.abs(s.amount_received - (s.amount_reported)) > 0.01));
  return { summary, outstanding, shortCollected, settlements, discrepancies, byProvider };
}

/** Order-level contribution for delivered orders in the range, and the period P&L-style breakdown. */
export async function profitability(db: Db, p: Range) {
  const [funnel, costs, ads, shipping, opex, products, channels] = await Promise.all([
    orderFunnel(db, p),
    one(db, `SELECT coalesce(sum(l.unit_cost * l.quantity),0)::float AS cogs, coalesce(sum(l.line_total) FILTER (WHERE l.unit_cost IS NULL),0)::float AS revenue_without_cost,
        coalesce(sum(l.line_total),0)::float AS line_revenue
      FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.status = 'delivered' AND o.ordered_at::date BETWEEN $1 AND $2`, [p.from, p.to]),
    one(db, `SELECT coalesce(sum(spend),0)::float AS spend FROM ad_metrics WHERE day BETWEEN $1 AND $2`, [p.from, p.to]),
    one(db, `SELECT coalesce(sum(s.shipping_cost),0)::float AS total, coalesce(sum(s.shipping_cost) FILTER (WHERE s.status IN ('failed','returned')),0)::float AS on_failed
      FROM shipments s JOIN orders o ON o.id = s.order_id WHERE o.ordered_at::date BETWEEN $1 AND $2`, [p.from, p.to]),
    one(db, `SELECT coalesce(sum(amount),0)::float AS total FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 AND category NOT IN ('advertising','delivery','purchases')`, [p.from, p.to]),
    productProfitability(db, p),
    many(db, `SELECT channel, count(*)::int AS orders, count(*) FILTER (WHERE status = 'delivered')::int AS delivered, coalesce(sum(total) FILTER (WHERE status = 'delivered'),0)::float AS delivered_value
      FROM orders WHERE ordered_at::date BETWEEN $1 AND $2 GROUP BY channel ORDER BY orders DESC`, [p.from, p.to]),
  ]);
  const deliveredRevenue = funnel.delivered_value;
  const contribution = deliveredRevenue - costs.cogs - shipping.total - funnel.refunds - ads.spend;
  const costCoverage = costs.line_revenue > 0 ? r1(((costs.line_revenue - costs.revenue_without_cost) / costs.line_revenue) * 100) : null;
  return {
    period: p, funnel,
    waterfall: [
      { key: 'placed', label: 'Orders placed', amount: funnel.placed_value },
      { key: 'delivered', label: 'Delivered sales', amount: deliveredRevenue },
      { key: 'collected', label: 'Cash collected', amount: funnel.collected },
      { key: 'outstanding', label: 'Delivered, not yet collected', amount: funnel.outstanding },
    ],
    costs: { productCosts: costs.cogs, shipping: shipping.total, shippingOnFailed: shipping.on_failed, refunds: funnel.refunds, advertising: ads.spend, operating: opex.total },
    contribution: { amount: r2(contribution), marginPct: deliveredRevenue > 0 ? r1((contribution / deliveredRevenue) * 100) : null },
    netEstimate: { amount: r2(contribution - opex.total), label: 'estimate' },
    products, channels,
    assumptions: [
      'Delivered sales count orders with status delivered, including the delivery fee charged to the customer.',
      'Shipping costs include failed and returned deliveries, which the business still pays for.',
      'Advertising is the spend reported by the ad platforms for the period; advertising and delivery expenses are not counted twice.',
      `Product cost is known for ${costCoverage ?? 0}% of delivered product revenue; the rest has no recorded cost.`,
      'Net estimate subtracts recorded operating expenses; taxes and depreciation are not recorded, so it is not an accounting profit.',
    ],
    costCoveragePct: costCoverage,
  };
}

export async function productProfitability(db: Db, p: Range) {
  const rows = await many(db, `
    WITH ol AS (
      SELECT l.product_id, o.status, l.quantity::float AS qty, l.line_total::float AS revenue, (l.unit_cost * l.quantity)::float AS cogs,
             -- delivery cost allocated to lines by value share of the order
             coalesce(s.shipping_cost,0)::float * (l.line_total / nullif(o.subtotal,0))::float AS ship_alloc
        FROM order_lines l JOIN orders o ON o.id = l.order_id LEFT JOIN shipments s ON s.order_id = o.id
       WHERE o.ordered_at::date BETWEEN $1 AND $2 AND o.status <> 'cancelled')
    SELECT p.id, p.name, p.sku, p.variant, p.category, p.unit_price::float AS price, p.unit_cost::float AS cost,
      coalesce(sum(ol.qty) FILTER (WHERE ol.status = 'delivered'),0)::float AS units_delivered,
      coalesce(sum(ol.revenue) FILTER (WHERE ol.status = 'delivered'),0)::float AS delivered_revenue,
      coalesce(sum(ol.cogs) FILTER (WHERE ol.status = 'delivered'),0)::float AS cogs,
      coalesce(sum(ol.ship_alloc),0)::float AS shipping_allocated,
      count(*) FILTER (WHERE ol.status IN ('shipped','delivered','returned'))::int AS lines_shipped,
      count(*) FILTER (WHERE ol.status = 'returned')::int AS lines_returned,
      (SELECT count(*)::int FROM customer_feedback f WHERE f.product_id = p.id AND f.kind IN ('complaint','refund','return') AND f.occurred_at::date BETWEEN $1 AND $2) AS complaints
    FROM products p LEFT JOIN ol ON ol.product_id = p.id
    WHERE p.deleted_at IS NULL AND p.kind = 'product'
    GROUP BY p.id ORDER BY delivered_revenue DESC`, [p.from, p.to]);
  return rows.map((r) => {
    const contribution = r.delivered_revenue - r.cogs - r.shipping_allocated;
    return { ...r, contribution: r2(contribution), contributionPct: r.delivered_revenue > 0 ? r1((contribution / r.delivered_revenue) * 100) : null,
      returnRatePct: r.lines_shipped ? r1((r.lines_returned / r.lines_shipped) * 100) : null, costKnown: r.cost !== null };
  });
}

/** Campaigns connected to store orders (attribution: order.campaign_id), delivered sales, collections and contribution. */
export async function campaignPerformance(db: Db, p: Range) {
  const rows = await many(db, `
    WITH m AS (SELECT campaign_id, sum(spend)::float AS spend, sum(impressions)::float AS impressions, sum(clicks)::float AS clicks,
                      sum(reported_conversions)::float AS reported_conversions, sum(reported_revenue)::float AS reported_revenue, sum(video_views)::float AS video_views
                 FROM ad_metrics WHERE ad_group_id IS NULL AND day BETWEEN $1 AND $2 GROUP BY campaign_id),
         o AS (SELECT o.campaign_id, count(*)::int AS orders, count(*) FILTER (WHERE o.confirmed_at IS NOT NULL)::int AS confirmed,
                      count(*) FILTER (WHERE o.status = 'delivered')::int AS delivered, count(*) FILTER (WHERE o.status IN ('cancelled','returned'))::int AS lost,
                      coalesce(sum(o.total) FILTER (WHERE o.status = 'delivered'),0)::float AS delivered_revenue,
                      coalesce(sum(o.total) FILTER (WHERE o.payment_status = 'paid'),0)::float AS collected,
                      coalesce(sum(o.refund_amount) FILTER (WHERE o.status = 'returned'),0)::float AS refunds,
                      coalesce(sum((SELECT sum(l.unit_cost*l.quantity) FROM order_lines l WHERE l.order_id = o.id)) FILTER (WHERE o.status = 'delivered'),0)::float AS cogs,
                      coalesce(sum((SELECT s.shipping_cost FROM shipments s WHERE s.order_id = o.id)),0)::float AS shipping
                 FROM orders o WHERE o.campaign_id IS NOT NULL AND o.ordered_at::date BETWEEN $1 AND $2 GROUP BY o.campaign_id)
    SELECT c.id, c.name, c.platform, c.objective, c.status, c.synthetic, c.daily_budget::float AS daily_budget,
      coalesce(m.spend,0) AS spend, coalesce(m.impressions,0) AS impressions, coalesce(m.clicks,0) AS clicks, m.reported_conversions, m.reported_revenue, m.video_views,
      coalesce(o.orders,0) AS orders, coalesce(o.confirmed,0) AS confirmed, coalesce(o.delivered,0) AS delivered, coalesce(o.lost,0) AS lost,
      coalesce(o.delivered_revenue,0) AS delivered_revenue, coalesce(o.collected,0) AS collected, coalesce(o.refunds,0) AS refunds, coalesce(o.cogs,0) AS cogs, coalesce(o.shipping,0) AS shipping
    FROM campaigns c LEFT JOIN m ON m.campaign_id = c.id LEFT JOIN o ON o.campaign_id = c.id
    WHERE m.campaign_id IS NOT NULL OR o.campaign_id IS NOT NULL ORDER BY spend DESC`, [p.from, p.to]);
  return rows.map((r) => {
    const contribution = r.delivered_revenue - r.cogs - r.shipping - r.refunds - r.spend;
    return { ...r,
      ctrPct: r.impressions ? r1((r.clicks / r.impressions) * 100) : null,
      cpc: r.clicks ? r2(r.spend / r.clicks) : null,
      cpm: r.impressions ? r2((r.spend / r.impressions) * 1000) : null,
      platformRoas: r.reported_revenue !== null && r.spend ? r2(r.reported_revenue / r.spend) : null,
      deliveredRoas: r.spend ? r2(r.delivered_revenue / r.spend) : null,
      costPerOrder: r.orders ? r2(r.spend / r.orders) : null,
      costPerDelivered: r.delivered ? r2(r.spend / r.delivered) : null,
      orderConversionPct: r.clicks ? r1((r.orders / r.clicks) * 100) : null,
      deliveryRatePct: r.orders ? r1((r.delivered / r.orders) * 100) : null,
      contribution: r2(contribution), contributionPerOrder: r.delivered ? r2(contribution / r.delivered) : null,
    };
  });
}

/** Spend and orders over two consecutive halves of the range, per campaign — used to detect spend rising while contribution falls. */
export async function campaignTrend(db: Db, p: Range) {
  const mid = new Date((new Date(p.from).getTime() + new Date(p.to).getTime()) / 2).toISOString().slice(0, 10);
  const next = new Date(new Date(mid).getTime() + 86400000).toISOString().slice(0, 10);
  const [a, b] = await Promise.all([campaignPerformance(db, { from: p.from, to: mid }), campaignPerformance(db, { from: next, to: p.to })]);
  return b.map((x) => ({ ...x, previous: a.find((y) => y.id === x.id) ?? null, halves: { first: { from: p.from, to: mid }, second: { from: next, to: p.to } } }));
}

export async function orderSources(db: Db, p: Range) {
  return many(db, `SELECT coalesce(c.platform, CASE WHEN o.channel IN ('instagram','facebook','tiktok') THEN o.channel ELSE 'none' END) AS source,
      count(*)::int AS orders, round(count(*)::numeric / sum(count(*)) OVER () * 100, 1)::float AS share_pct
    FROM orders o LEFT JOIN campaigns c ON c.id = o.campaign_id WHERE o.ordered_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [p.from, p.to]);
}

export async function organicPerformance(db: Db, p: Range) {
  const [posts, byFormat] = await Promise.all([
    many(db, `SELECT cp.*, p.name AS product, (coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::int AS interactions,
        round(((coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::numeric / nullif(reach,0) * 100), 2)::float AS engagement_rate_pct
      FROM content_posts cp LEFT JOIN products p ON p.id = cp.product_id WHERE cp.published_at::date BETWEEN $1 AND $2 ORDER BY published_at DESC`, [p.from, p.to]),
    many(db, `SELECT platform, format, count(*)::int AS posts, round(avg(reach))::int AS avg_reach,
        round(avg((coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::numeric / nullif(reach,0) * 100), 2)::float AS avg_engagement_pct
      FROM content_posts WHERE published_at::date BETWEEN $1 AND $2 GROUP BY platform, format ORDER BY avg_engagement_pct DESC NULLS LAST`, [p.from, p.to]),
  ]);
  return { posts, byFormat };
}

/** Orders that deserve a human check: same phone with several open orders within a day, or repeated refused deliveries. Never a fraud verdict. */
export async function orderAnomalies(db: Db) {
  const [duplicates, refusals] = await Promise.all([
    many(db, `SELECT c.id AS customer_id, c.name, c.phone, count(*)::int AS orders, min(o.ordered_at) AS first_at, max(o.ordered_at) AS last_at, array_agg(o.id) AS order_ids
      FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.ordered_at >= now() - interval '30 days' AND o.status IN ('new','confirmed','preparing')
     GROUP BY c.id HAVING count(*) >= 2 AND max(o.ordered_at) - min(o.ordered_at) < interval '24 hours'`),
    many(db, `SELECT c.id AS customer_id, c.name, c.phone, count(*) FILTER (WHERE s.status IN ('failed','returned') AND o.delivered_at IS NULL)::int AS failed_deliveries, count(*)::int AS shipments,
        array_agg(o.id) FILTER (WHERE s.status IN ('failed','returned') AND o.delivered_at IS NULL) AS order_ids
      FROM shipments s JOIN orders o ON o.id = s.order_id JOIN customers c ON c.id = o.customer_id
     WHERE s.shipped_at >= now() - interval '90 days' GROUP BY c.id
     -- a pattern, not bad luck: at least 3 refusals making up half or more of this customer's shipments
    HAVING count(*) FILTER (WHERE s.status IN ('failed','returned') AND o.delivered_at IS NULL) >= 3
       AND count(*) FILTER (WHERE s.status IN ('failed','returned') AND o.delivered_at IS NULL) * 2 >= count(*)
     ORDER BY 4 DESC LIMIT 10`),
  ]);
  return { duplicates, refusals };
}

export async function lastDays(db: Db, days: number): Promise<Range> {
  const r = await one(db, `SELECT current_date::text AS today`);
  const to = new Date(`${r.today}T00:00:00Z`);
  return { from: new Date(to.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
