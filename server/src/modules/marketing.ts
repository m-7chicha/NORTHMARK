import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { idParam, route } from '../core/http.js';
import { requestApproval } from '../growth/approvals.js';
import { getProvider } from '../ai/provider.js';
import { campaignPerformance, campaignTrend, lastDays, orderSources, organicPerformance, productProfitability } from '../ops/commerce.js';
import { act } from './stock-sales.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LANGS = ['fr', 'ar', 'dz', 'en'] as const;
type Lang = (typeof LANGS)[number];
const KINDS = ['post_idea', 'caption', 'ad_copy', 'reel_concept', 'video_script', 'hook', 'cta'] as const;
type Kind = (typeof KINDS)[number];
const STAGES = ['objective', 'research', 'strategy', 'content', 'budget', 'execution', 'monitoring', 'optimization', 'impact'] as const;

// Deterministic copy templates used when no AI provider is configured. They only use the merchant's own product data.
const T: Record<Lang, { hook: string[]; cta: string[]; caption: (p: any, a: string) => string; ad: (p: any, a: string) => string; idea: (p: any, f: string) => string; script: (p: any) => string[] }> = {
  fr: {
    hook: ['Vous cherchez {name} ? Regardez ça.', '3 raisons de choisir {name}', 'Ce que personne ne vous dit sur {category}', 'Avant / après avec {name}'],
    cta: ['Commandez maintenant — paiement à la livraison', 'Écrivez-nous en message pour commander', 'Stock limité : commandez aujourd’hui'],
    caption: (p, a) => `${p.name} à ${p.priceText}. ${a ? `Pensé pour ${a}. ` : ''}Livraison partout, paiement à la livraison.`,
    ad: (p, a) => `${p.name} — ${p.priceText}. ${a ? `Idéal pour ${a}. ` : ''}Commandez en 1 minute, payez à la réception.`,
    idea: (p, f) => `${f === 'reel' ? 'Reel' : 'Publication'} : montrer ${p.name} en situation réelle, avec le prix (${p.priceText}) visible dès la première seconde.`,
    script: (p) => [`0–2 s : accroche à l’écran — « ${p.name} : vous allez l’adorer »`, `2–8 s : gros plan sur le produit en utilisation`, `8–12 s : prix ${p.priceText} et livraison`, `12–15 s : appel à l’action — commande par message`],
  },
  ar: {
    hook: ['تبحث عن {name}؟ شاهد هذا.', '3 أسباب لاختيار {name}', 'ما لا يخبرك به أحد عن {category}', 'قبل وبعد مع {name}'],
    cta: ['اطلب الآن — الدفع عند الاستلام', 'راسلنا لتطلب', 'الكمية محدودة: اطلب اليوم'],
    caption: (p, a) => `${p.name} بسعر ${p.priceText}. ${a ? `مناسب لـ${a}. ` : ''}توصيل لكل الولايات والدفع عند الاستلام.`,
    ad: (p, a) => `${p.name} — ${p.priceText}. ${a ? `مثالي لـ${a}. ` : ''}اطلب في دقيقة وادفع عند الاستلام.`,
    idea: (p, f) => `${f === 'reel' ? 'ريلز' : 'منشور'}: عرض ${p.name} في استخدام حقيقي مع إظهار السعر (${p.priceText}) من الثانية الأولى.`,
    script: (p) => [`0–2 ث: عبارة جذابة على الشاشة — «${p.name}: ستحبه»`, '2–8 ث: لقطة قريبة للمنتج أثناء الاستخدام', `8–12 ث: السعر ${p.priceText} والتوصيل`, '12–15 ث: دعوة للطلب عبر الرسائل'],
  },
  dz: {
    hook: ['راك تحوس على {name}؟ شوف هادي.', '3 أسباب باش تختار {name}', 'واش ما يقولولكش على {category}', 'قبل وبعد مع {name}'],
    cta: ['أطلب دركا — الخلاص عند الاستلام', 'بعثلنا ميساج باش تطلب', 'الكمية محدودة: أطلب اليوم'],
    caption: (p, a) => `${p.name} بـ${p.priceText}. ${a ? `مليح لـ${a}. ` : ''}توصيل لـ58 ولاية والخلاص عند الاستلام.`,
    ad: (p, a) => `${p.name} — ${p.priceText}. ${a ? `ممتاز لـ${a}. ` : ''}أطلب فدقيقة وخلّص كي توصلك.`,
    idea: (p, f) => `${f === 'reel' ? 'ريلز' : 'بوست'}: ورّي ${p.name} وهو يتستعمل، والسوما (${p.priceText}) باينة من الثانية الأولى.`,
    script: (p) => [`0–2 ث: جملة تجبد العين — «${p.name}: غادي يعجبك»`, '2–8 ث: لقطة قريبة للمنتوج وهو يتستعمل', `8–12 ث: السوما ${p.priceText} والتوصيل`, '12–15 ث: أطلب بميساج'],
  },
  en: {
    hook: ['Looking for {name}? Watch this.', '3 reasons to choose {name}', 'What nobody tells you about {category}', 'Before / after with {name}'],
    cta: ['Order now — pay on delivery', 'Send us a message to order', 'Limited stock: order today'],
    caption: (p, a) => `${p.name} for ${p.priceText}. ${a ? `Made for ${a}. ` : ''}Delivery everywhere, pay on delivery.`,
    ad: (p, a) => `${p.name} — ${p.priceText}. ${a ? `Perfect for ${a}. ` : ''}Order in one minute, pay when it arrives.`,
    idea: (p, f) => `${f === 'reel' ? 'Reel' : 'Post'}: show ${p.name} in real use, with the price (${p.priceText}) visible in the first second.`,
    script: (p) => [`0–2 s: on-screen hook — "${p.name}: you will love it"`, '2–8 s: close-up of the product in use', `8–12 s: price ${p.priceText} and delivery`, '12–15 s: call to action — order by message'],
  },
};

const fill = (s: string, p: any) => s.replace('{name}', p.name).replace('{category}', p.category ?? p.name);

async function productContext(db: Db, productId: string, currency: string) {
  const p = await one(db, `SELECT id, name, category, variant, unit_price::float AS price, unit_cost::float AS cost FROM products WHERE id = $1 AND deleted_at IS NULL`, [productId]);
  if (!p) throw notFound('Product');
  const range = await lastDays(db, 90);
  const prof = (await productProfitability(db, range)).find((x) => x.id === productId);
  const formats = await many(db, `SELECT format, round(avg((coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::numeric / nullif(reach,0) * 100), 2)::float AS engagement
      FROM content_posts WHERE published_at >= now() - interval '180 days' GROUP BY format ORDER BY engagement DESC NULLS LAST`);
  return { ...p, priceText: p.price !== null ? `${Math.round(p.price).toLocaleString('fr-FR')} ${currency}` : '', performance: prof ?? null, bestFormats: formats, period: range };
}

const AiContent = z.object({ items: z.array(z.object({ kind: z.enum(KINDS), title: z.string().max(200), text: z.string().max(3000), steps: z.array(z.string().max(300)).max(12).optional(), objective: z.string().max(300), audience: z.string().max(200).optional() })).min(1).max(20) });

export function marketingRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/marketing/overview', { perm: 'marketing:read', query: z.object({ days: z.coerce.number().int().min(7).max(366).default(90) }) }, async ({ db, query }) => {
    const p = await lastDays(db, query.days);
    const [campaigns, trend, organic, sources, byPlatform] = await Promise.all([
      campaignPerformance(db, p), campaignTrend(db, p), organicPerformance(db, p), orderSources(db, p),
      many(db, `SELECT c.platform, coalesce(sum(m.spend),0)::float AS spend, coalesce(sum(m.clicks),0)::int AS clicks, coalesce(sum(m.impressions),0)::bigint AS impressions
        FROM campaigns c JOIN ad_metrics m ON m.campaign_id = c.id AND m.ad_group_id IS NULL WHERE m.day BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [p.from, p.to]),
    ]);
    const spend = campaigns.reduce((s, c) => s + c.spend, 0);
    const delivered = campaigns.reduce((s, c) => s + c.delivered_revenue, 0);
    const contribution = campaigns.reduce((s, c) => s + c.contribution, 0);
    const connections = await many(db, `SELECT provider_id, status, last_success_at, external_account FROM integration_connections WHERE provider_id IN ('meta_ads','sandbox_meta_ads','sandbox_tiktok_ads','sandbox_meta') AND status <> 'revoked'`);
    return { period: p, totals: { spend, deliveredRevenue: delivered, contributionAfterAds: Math.round(contribution), deliveredRoas: spend ? Math.round((delivered / spend) * 100) / 100 : null },
      campaigns, trend, organic, sources, byPlatform, connections,
      definitions: {
        platformRoas: 'Revenue the ad platform attributes to the ads ÷ spend. Uses the platform’s own attribution; it is not store revenue.',
        deliveredRoas: 'Delivered order value from orders linked to the campaign ÷ spend.',
        contribution: 'Delivered order value − product cost − shipping cost − refunds − ad spend, for orders linked to the campaign.',
      } };
  });

  route(app, 'GET', '/api/marketing/campaigns/:id', { perm: 'marketing:read', query: z.object({ days: z.coerce.number().int().min(7).max(366).default(90) }) }, async ({ db, params, query }) => {
    const id = idParam(params);
    const c = await one(db, `SELECT * FROM campaigns WHERE id = $1`, [id]);
    if (!c) throw notFound('Campaign');
    const p = await lastDays(db, query.days);
    const [perf, daily, groups, orders] = await Promise.all([
      campaignPerformance(db, p).then((r) => r.find((x) => x.id === id) ?? null),
      many(db, `SELECT day, spend::float, clicks::int, impressions::int, reported_conversions::float AS conversions FROM ad_metrics WHERE campaign_id = $1 AND ad_group_id IS NULL AND day BETWEEN $2 AND $3 ORDER BY day`, [id, p.from, p.to]),
      many(db, `SELECT g.id, g.level, g.parent_id, g.name, g.audience, g.format, g.hook, pr.name AS product, coalesce(sum(m.spend),0)::float AS spend, coalesce(sum(m.clicks),0)::int AS clicks,
          coalesce(sum(m.impressions),0)::int AS impressions, sum(m.reported_conversions)::float AS conversions,
          round((sum(m.clicks)::numeric / nullif(sum(m.impressions),0) * 100), 2)::float AS ctr_pct, round((sum(m.spend) / nullif(sum(m.clicks),0))::numeric, 2)::float AS cpc
        FROM ad_groups g LEFT JOIN ad_metrics m ON m.ad_group_id = g.id AND m.day BETWEEN $2 AND $3 LEFT JOIN products pr ON pr.id = g.product_id WHERE g.campaign_id = $1 GROUP BY g.id, pr.name ORDER BY g.level, spend DESC`, [id, p.from, p.to]),
      many(db, `SELECT o.id, o.external_ref, o.status, o.total::float AS total, o.ordered_at, o.region FROM orders o WHERE o.campaign_id = $1 AND o.ordered_at::date BETWEEN $2 AND $3 ORDER BY o.ordered_at DESC LIMIT 300`, [id, p.from, p.to]),
    ]);
    return { campaign: c, period: p, performance: perf, daily, groups, orders };
  });

  // Manual or file-based ad reporting when no API connection exists.
  route(app, 'POST', '/api/marketing/metrics', { perm: 'marketing:write', body: z.object({ campaign: z.object({ platform: z.enum(['meta', 'tiktok', 'google', 'instagram', 'other']), name: z.string().min(1).max(200), objective: z.string().max(60).nullish() }),
    rows: z.array(z.object({ day: date, spend: z.coerce.number().min(0), impressions: z.coerce.number().int().min(0), clicks: z.coerce.number().int().min(0), conversions: z.coerce.number().min(0).nullish(), revenue: z.coerce.number().min(0).nullish() })).min(1).max(1000) }) },
    async ({ ctx, db, body: b }) => {
      const c = await one(db, `INSERT INTO campaigns (tenant_id, platform, external_id, name, objective, status) VALUES (app_tenant(), $1, $2, $3, $4, 'active')
        ON CONFLICT (tenant_id, platform, external_id) DO UPDATE SET name = EXCLUDED.name RETURNING *`, [b.campaign.platform, `manual:${b.campaign.name.toLowerCase()}`, b.campaign.name, b.campaign.objective ?? null]);
      for (const r of b.rows) await db.query(`INSERT INTO ad_metrics (tenant_id, campaign_id, ad_group_id, day, spend, impressions, clicks, reported_conversions, reported_revenue, source) VALUES (app_tenant(), $1, NULL, $2,$3,$4,$5,$6,$7,'manual')
        ON CONFLICT (campaign_id, ad_group_id, day) DO UPDATE SET spend = EXCLUDED.spend, impressions = EXCLUDED.impressions, clicks = EXCLUDED.clicks, reported_conversions = EXCLUDED.reported_conversions, reported_revenue = EXCLUDED.reported_revenue`,
        [c.id, r.day, r.spend, r.impressions, r.clicks, r.conversions ?? null, r.revenue ?? null]);
      await act(db, ctx, 'marketing.metrics_recorded', 'campaign', c.id, { rows: b.rows.length }, 'marketing:write');
      return { campaign: c, rows: b.rows.length };
    });

  // ---------------- campaign planning ----------------
  route(app, 'GET', '/api/marketing/plans', { perm: 'marketing:read' }, async ({ db }) =>
    many(db, `SELECT cp.*, (SELECT count(*)::int FROM content_items ci WHERE ci.plan_id = cp.id AND ci.status <> 'discarded') AS content_count,
        (SELECT json_agg(p.name) FROM products p WHERE p.id = ANY(cp.product_ids)) AS products FROM campaign_plans cp ORDER BY cp.updated_at DESC`));

  const planSchema = z.object({ name: z.string().min(1).max(200), objective: z.enum(['awareness', 'engagement', 'traffic', 'leads', 'sales', 'launch', 'retention']), productIds: z.array(z.string().uuid()).max(20).default([]),
    audience: z.string().max(500).nullish(), angle: z.string().max(500).nullish(), channels: z.array(z.string().max(30)).max(8).default([]), budget: z.coerce.number().min(0).nullish(),
    startsOn: date.nullish(), endsOn: date.nullish(), kpiTargets: z.record(z.string(), z.coerce.number()).default({}), notes: z.string().max(4000).nullish(), stage: z.enum(STAGES).optional(), campaignIds: z.array(z.string().uuid()).max(20).optional() });
  route(app, 'POST', '/api/marketing/plans', { perm: 'marketing:write', body: planSchema }, async ({ ctx, db, body: b }) => {
    const p = await one(db, `INSERT INTO campaign_plans (tenant_id, name, objective, product_ids, audience, angle, channels, budget, starts_on, ends_on, kpi_targets, notes, created_by) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [b.name, b.objective, b.productIds, b.audience ?? null, b.angle ?? null, b.channels, b.budget ?? null, b.startsOn ?? null, b.endsOn ?? null, JSON.stringify(b.kpiTargets), b.notes ?? null, ctx.userId]);
    await act(db, ctx, 'campaign_plan.created', 'campaign_plan', p.id, b, 'marketing:write');
    return p;
  });
  route(app, 'PATCH', '/api/marketing/plans/:id', { perm: 'marketing:write', body: planSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const cur = await one(db, `SELECT * FROM campaign_plans WHERE id = $1`, [id]);
    if (!cur) throw notFound('Campaign plan');
    const cols: Record<string, string> = { name: 'name', objective: 'objective', productIds: 'product_ids', audience: 'audience', angle: 'angle', channels: 'channels', budget: 'budget', startsOn: 'starts_on', endsOn: 'ends_on', kpiTargets: 'kpi_targets', notes: 'notes', stage: 'stage', campaignIds: 'campaign_ids' };
    const sets: string[] = []; const vals: unknown[] = [];
    for (const [k, c] of Object.entries(cols)) if (k in b) { vals.push(k === 'kpiTargets' ? JSON.stringify((b as any)[k]) : (b as any)[k]); sets.push(`${c} = $${vals.length + 1}`); }
    // Changing an approved plan (other than its stage or linked campaigns) sends it back to draft.
    const material = Object.keys(b).some((k) => !['stage', 'campaignIds', 'notes'].includes(k));
    if (material && ['approved', 'awaiting_approval'].includes(cur.status)) sets.push(`status = 'draft'`);
    const p = await one(db, `UPDATE campaign_plans SET ${[...sets, 'updated_at = now()'].join(', ')} WHERE id = $1 RETURNING *`, [id, ...vals]);
    await act(db, ctx, 'campaign_plan.updated', 'campaign_plan', id, b, 'marketing:write');
    return p;
  });
  route(app, 'POST', '/api/marketing/plans/:id/request-approval', { perm: 'marketing:write' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const p = await one(db, `SELECT * FROM campaign_plans WHERE id = $1 FOR UPDATE`, [id]);
    if (!p) throw notFound('Campaign plan');
    if (p.status === 'awaiting_approval') throw badRequest('This plan is already waiting for approval');
    const content = await many(db, `SELECT kind, title, language FROM content_items WHERE plan_id = $1 AND status <> 'discarded'`, [id]);
    const payload = { plan: { name: p.name, objective: p.objective, budget: p.budget, channels: p.channels, startsOn: p.starts_on, endsOn: p.ends_on, audience: p.audience, angle: p.angle }, content };
    const a = await requestApproval(db, ctx.tenantId, { subjectType: 'campaign_plan', subjectId: id, action: 'launch_campaign', riskLevel: p.budget ? 4 : 3,
      summary: `Launch campaign plan "${p.name}"`, target: (p.channels ?? []).join(', ') || 'Marketing channels',
      changes: { budget: p.budget, starts: p.starts_on, ends: p.ends_on, contentPieces: content.length }, scope: `${content.length} content piece(s); budget ${p.budget ?? 'not set'}`,
      consequences: 'Approving records the decision. Nothing is published and no ad budget is spent by the platform: publishing and ad changes are done in the ad platform by an authorised person (or by a connected integration with its own approval).',
      payload, requiresExplicitConfirmation: !!p.budget, requestedByUserId: ctx.userId });
    await db.query(`UPDATE campaign_plans SET status = 'awaiting_approval', approval_id = $2, updated_at = now() WHERE id = $1`, [id, a.id]);
    return a;
  });

  // ---------------- content studio ----------------
  route(app, 'GET', '/api/marketing/content', { perm: 'marketing:read', query: z.object({ planId: z.string().uuid().optional() }) }, async ({ db, query }) =>
    many(db, `SELECT ci.*, p.name AS product FROM content_items ci LEFT JOIN products p ON p.id = ci.product_id WHERE ($1::uuid IS NULL OR ci.plan_id = $1) AND ci.status <> 'discarded' ORDER BY coalesce(ci.scheduled_for, ci.created_at::date) DESC, ci.created_at DESC LIMIT 500`, [query.planId ?? null]));

  route(app, 'POST', '/api/marketing/content/generate', { perm: 'marketing:write', body: z.object({ productId: z.string().uuid(), kinds: z.array(z.enum(KINDS)).min(1).max(7), language: z.enum(LANGS).default('fr'),
    platform: z.enum(['instagram', 'facebook', 'tiktok']).default('instagram'), audience: z.string().max(200).nullish(), angle: z.string().max(300).nullish(), variants: z.coerce.number().int().min(1).max(3).default(1), planId: z.string().uuid().nullish() }) },
    async ({ ctx, db, body: b }) => {
      const p = await productContext(db, b.productId, ctx.currency);
      const provider = getProvider();
      const audience = b.audience ?? '';
      const best = p.bestFormats[0]?.format ?? 'reel';
      let items: { kind: Kind; title: string; body: Record<string, unknown> }[] = [];
      let generatedBy: 'ai' | 'template' = 'template';
      let note: string | null = provider.available ? null : 'AI writing is not switched on, so these are template drafts filled with your product data. Edit them before use.';
      if (provider.available) {
        try {
          const r = await provider.generate({
            system: 'You are a marketing copywriter for a small online shop. Write only about the product data given. Never invent features, discounts, reviews, prices or claims not present in the data. Keep it short and concrete.',
            instruction: `Write ${b.kinds.join(', ')} for ${b.platform} in ${({ fr: 'French', ar: 'Modern Standard Arabic', dz: 'Algerian Darja (Arabic script)', en: 'English' })[b.language]}. ${b.variants} variant(s) each. Audience: ${audience || 'not specified'}. Angle: ${b.angle ?? 'not specified'}. For video scripts give timed steps. State the objective of each piece.`,
            data: JSON.stringify({ product: { name: p.name, category: p.category, variant: p.variant, price: p.priceText }, performance: p.performance && { unitsDelivered: p.performance.units_delivered, returnRatePct: p.performance.returnRatePct }, bestFormats: p.bestFormats }),
            schema: AiContent, maxTokens: 4000,
          });
          items = r.output.items.map((i) => ({ kind: i.kind, title: i.title, body: { text: i.text, steps: i.steps ?? null, objective: i.objective, audience: i.audience ?? audience } }));
          generatedBy = 'ai';
        } catch (e) { note = `AI writing failed (${(e as Error).message}); template drafts were produced instead.`; }
      }
      if (!items.length) {
        const t = T[b.language];
        for (const kind of b.kinds) for (let v = 0; v < b.variants; v++) {
          const hook = fill(t.hook[v % t.hook.length], p), cta = t.cta[v % t.cta.length];
          const body: Record<Kind, Record<string, unknown>> = {
            hook: { text: hook, objective: 'Stop the scroll in the first 2 seconds' },
            cta: { text: cta, objective: 'Turn attention into an order' },
            caption: { text: `${t.caption(p, audience)}\n${cta}`, hashtags: [`#${p.name.replace(/\s+/g, '')}`, p.category ? `#${p.category.replace(/\s+/g, '')}` : null, '#dz'].filter(Boolean), objective: 'Engagement and messages' },
            ad_copy: { text: `${hook}\n${t.ad(p, audience)}\n${cta}`, objective: 'Orders from cold audiences' },
            post_idea: { text: t.idea(p, best), objective: `Use your best-performing format (${best})`, evidence: p.bestFormats.slice(0, 3) },
            reel_concept: { text: t.idea(p, 'reel'), hook, cta, objective: 'Reach and orders' },
            video_script: { text: hook, steps: t.script(p), cta, objective: 'A 15-second video you can film with a phone' },
          };
          items.push({ kind, title: `${kind.replace('_', ' ')} — ${p.name}${b.variants > 1 ? ` (version ${v + 1})` : ''}`, body: { ...body[kind], audience } });
        }
      }
      const created = [];
      let first: string | null = null;
      for (const i of items) {
        const r: any = await one(db, `INSERT INTO content_items (tenant_id, plan_id, product_id, kind, platform, language, title, body, variant_of, generated_by, created_by) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
          [b.planId ?? null, b.productId, i.kind, b.platform, b.language, i.title, JSON.stringify(i.body), first && items.filter((x) => x.kind === i.kind).length > 1 ? first : null, generatedBy, ctx.userId]);
        first ??= r.id; created.push(r);
      }
      await act(db, ctx, 'content.generated', 'product', b.productId, { kinds: b.kinds, language: b.language, generatedBy, count: created.length }, 'marketing:write');
      return { items: created, generatedBy, note, grounding: { product: p.name, price: p.priceText, bestFormats: p.bestFormats } };
    });

  route(app, 'PATCH', '/api/marketing/content/:id', { perm: 'marketing:write', body: z.object({ title: z.string().max(200).optional(), body: z.record(z.string(), z.unknown()).optional(), status: z.enum(['draft', 'approved', 'scheduled', 'published', 'discarded']).optional(), scheduledFor: date.nullish() }) },
    async ({ ctx, db, body: b, params }) => {
      const id = idParam(params);
      // Publishing happens outside the platform; marking "published" records what a person did.
      if (b.status && ['approved', 'scheduled', 'published'].includes(b.status) && !ctx.permissions.includes('*') && !ctx.permissions.includes('marketing:approve')) throw badRequest('Approving or scheduling content needs the marketing approval permission');
      const c = await one(db, `UPDATE content_items SET title = coalesce($2, title), body = coalesce($3, body), status = coalesce($4, status), scheduled_for = CASE WHEN $5::boolean THEN $6::date ELSE scheduled_for END WHERE id = $1 RETURNING *`,
        [id, b.title ?? null, b.body ? JSON.stringify(b.body) : null, b.status ?? null, 'scheduledFor' in b, b.scheduledFor ?? null]);
      if (!c) throw notFound('Content');
      await act(db, ctx, 'content.updated', 'content_item', id, b, b.status && b.status !== 'draft' ? 'marketing:approve' : 'marketing:write');
      return c;
    });

  /** Content calendar: spread drafts over weeks, preferring the formats and days that performed best for this business. */
  route(app, 'POST', '/api/marketing/content/calendar', { perm: 'marketing:write', body: z.object({ planId: z.string().uuid().nullish(), productIds: z.array(z.string().uuid()).min(1).max(10), startOn: date, weeks: z.coerce.number().int().min(1).max(8).default(2), perWeek: z.coerce.number().int().min(1).max(7).default(3), language: z.enum(LANGS).default('fr') }) },
    async ({ ctx, db, body: b }) => {
      const days = await many(db, `SELECT extract(isodow FROM published_at)::int AS dow, round(avg((coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::numeric / nullif(reach,0) * 100), 2)::float AS eng FROM content_posts WHERE published_at >= now() - interval '180 days' GROUP BY 1 ORDER BY 2 DESC NULLS LAST`);
      const formats = await many(db, `SELECT format FROM content_posts WHERE published_at >= now() - interval '180 days' GROUP BY format ORDER BY avg((coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0))::numeric / nullif(reach,0)) DESC NULLS LAST`);
      const bestDays = (days.length ? days.map((d) => d.dow) : [2, 4, 6]).slice(0, b.perWeek).sort();
      const fmts = formats.length ? formats.map((f) => f.format) : ['reel', 'post'];
      const start = new Date(`${b.startOn}T00:00:00Z`);
      const monday = new Date(start.getTime() - (((start.getUTCDay() + 6) % 7)) * 86400000);
      const created = [];
      let n = 0;
      for (let w = 0; w < b.weeks; w++) for (const dow of bestDays) {
        const day = new Date(monday.getTime() + (w * 7 + dow - 1) * 86400000);
        if (day < start) continue;
        const p = await productContext(db, b.productIds[n % b.productIds.length], ctx.currency);
        const format = fmts[n % fmts.length];
        created.push(await one(db, `INSERT INTO content_items (tenant_id, plan_id, product_id, kind, platform, language, title, body, generated_by, status, scheduled_for, created_by) VALUES (app_tenant(), $1,$2,'calendar_entry','instagram',$3,$4,$5,'template','draft',$6,$7) RETURNING *`,
          [b.planId ?? null, p.id, b.language, `${format} — ${p.name}`, JSON.stringify({ format, idea: T[b.language].idea(p, format), reason: days.length ? 'Day and format chosen from your best recent engagement' : 'No past posts recorded: default spacing' }), day.toISOString().slice(0, 10), ctx.userId]));
        n++;
      }
      await act(db, ctx, 'content.calendar_created', 'campaign_plan', b.planId ?? null, { entries: created.length }, 'marketing:write');
      return { entries: created, basis: days.length ? 'your recorded post engagement by weekday and format' : 'no recorded posts — even spacing' };
    });
}
