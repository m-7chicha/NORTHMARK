import type { Db } from '../../db/pool.js';
import { many, one } from '../../db/pool.js';
import { createTask } from '../../team/tasks.js';
import { createOrder, transitionOrder } from '../../modules/commerce.js';
import { recordMovement } from '../../ops/stock.js';
import { type Api, addMember, daysAgo, inTenant, iso, prng, signUp, today, ymd, DAY } from './common.js';

/**
 * E-commerce persona — Demo Nova Store, Algiers. Online orders, delivery and cash on delivery, Meta/TikTok ads.
 * Built-in scenarios (spec §4.3–4.5): a broad Meta campaign with many clicks but weak delivered profit and rising
 * spend; a small profitable retargeting campaign; one courier failing in one region; COD collections not settled;
 * two low-stock products; a product with clustered returns and complaints; a stale TikTok Ads sync; Meta dependency.
 */
export const ECOM = { email: 'ecom.owner@ignite3.test', password: 'TestOnly-Ecom-2026!', opsEmail: 'ecom.ops@ignite3.test', opsPassword: 'TestOnly-EcomOps-2026!', mkEmail: 'ecom.marketing@ignite3.test', mkPassword: 'TestOnly-EcomMkt-2026!' };

type P = { name: string; sku: string; category: string; variant?: string; cost: number; price: number; sup: string; weight: number; low?: boolean; slow?: boolean; returns?: number; heavy?: boolean };
const PRODUCTS: P[] = [
  { name: 'Écouteurs sans fil Pulse', sku: 'AUD-PULSE-N', category: 'Audio', variant: 'Noir', cost: 1500, price: 3900, sup: 'ali', weight: 16 },
  { name: 'Écouteurs sans fil Pulse', sku: 'AUD-PULSE-B', category: 'Audio', variant: 'Blanc', cost: 1500, price: 3900, sup: 'ali', weight: 8 },
  { name: 'Organisateur maquillage rotatif', sku: 'BEA-ORGA', category: 'Beauté', cost: 700, price: 1900, sup: 'hamiz', weight: 14 },
  { name: 'Montre connectée Fit', sku: 'TEC-FIT', category: 'Tech', cost: 2800, price: 5900, sup: 'ali', weight: 7 },
  { name: 'Lampe LED de bureau', sku: 'MAI-LAMP', category: 'Maison', cost: 1200, price: 2900, sup: 'hamiz', weight: 6 },
  { name: 'Mini blender portable', sku: 'CUI-BLEN', category: 'Cuisine', cost: 2100, price: 3500, sup: 'shenzhen', weight: 3, low: true },
  { name: 'Diffuseur d’arômes', sku: 'MAI-DIFF', category: 'Maison', cost: 1300, price: 3200, sup: 'shenzhen', weight: 3, low: true },
  { name: 'Brosse lissante chauffante', sku: 'BEA-BROS', category: 'Beauté', cost: 2100, price: 4500, sup: 'shenzhen', weight: 7, returns: 0.12 },
  { name: 'Tapis de yoga 6 mm', sku: 'SPO-YOGA', category: 'Sport', cost: 1650, price: 2500, sup: 'oran', weight: 5, heavy: true },
  { name: 'Coque magnétique téléphone', sku: 'ACC-COQ', category: 'Accessoires', cost: 380, price: 990, sup: 'hamiz', weight: 6 },
  { name: 'Sac banane urbain', sku: 'ACC-SAC', category: 'Accessoires', cost: 900, price: 2200, sup: 'oran', weight: 4 },
  { name: 'Kit ongles gel UV', sku: 'BEA-ONGL', category: 'Beauté', cost: 2600, price: 3900, sup: 'ali', weight: 0, slow: true },
];
const SUPPLIERS = [
  { key: 'ali', name: 'AliSource Import', category: 'Import Asie', paymentTermsDays: 0, leadTimeDays: 15, contactName: 'Agent import' },
  { key: 'hamiz', name: 'Grossiste El Hamiz', category: 'Grossiste local', paymentTermsDays: 15, leadTimeDays: 3, contactName: 'Karim' },
  { key: 'shenzhen', name: 'Shenzhen Direct Trading', category: 'Import Asie', paymentTermsDays: 0, leadTimeDays: 20, contactName: 'Sales desk' },
  { key: 'oran', name: 'Oran Wholesale', category: 'Grossiste local', paymentTermsDays: 30, leadTimeDays: 4, contactName: 'Meriem' },
];
const REGIONS: [string, number][] = [['Alger', 0.32], ['Oran', 0.16], ['Constantine', 0.14], ['Blida', 0.1], ['Sétif', 0.09], ['Annaba', 0.08], ['Tizi Ouzou', 0.06], ['Béjaïa', 0.05]];
// Campaigns: [key, platform, name, objective, daily spend first half, last 30 days, orders per 1000 DZD spend, confirm rate, extra fail rate, clicks per 1000 DZD, focus skus]
const CAMPAIGNS = [
  { key: 'broad', platform: 'meta', name: 'Écouteurs — audience large', objective: 'sales', spend: [3600, 6200], opk: 0.62, confirm: 0.68, fail: 0.10, cpk: 42, skus: ['AUD-PULSE-N', 'AUD-PULSE-B'], report: 1.6 },
  { key: 'retarget', platform: 'meta', name: 'Retargeting visiteurs 30 jours', objective: 'sales', spend: [1400, 1500], opk: 1.05, confirm: 0.95, fail: 0.0, cpk: 18, skus: ['TEC-FIT', 'MAI-LAMP', 'BEA-ORGA', 'CUI-BLEN', 'MAI-DIFF'], report: 1.1 },
  { key: 'brosse', platform: 'meta', name: 'Brosse lissante — lancement', objective: 'launch', spend: [1600, 1600], opk: 0.55, confirm: 0.88, fail: 0.04, cpk: 30, skus: ['BEA-BROS'], report: 1.3 },
  { key: 'tt-orga', platform: 'tiktok', name: 'TikTok — Organisateur Spark Ads', objective: 'sales', spend: [1500, 1600], opk: 0.9, confirm: 0.9, fail: 0.03, cpk: 55, skus: ['BEA-ORGA', 'ACC-COQ'], report: 1.2 },
  { key: 'tt-ugc', platform: 'tiktok', name: 'TikTok — Gadgets vidéos UGC', objective: 'traffic', spend: [900, 900], opk: 0.7, confirm: 0.88, fail: 0.05, cpk: 60, skus: ['ACC-SAC', 'SPO-YOGA', 'MAI-LAMP', 'CUI-BLEN', 'MAI-DIFF'], report: 1.0 },
] as const;
const FIRST = ['Amine', 'Sara', 'Yasmine', 'Mehdi', 'Nour', 'Rania', 'Walid', 'Imane', 'Bilal', 'Lydia', 'Sofiane', 'Ines', 'Karim', 'Meriem', 'Yanis', 'Amel', 'Hichem', 'Dounia', 'Anis', 'Feriel'];
const LAST = ['B.', 'K.', 'M.', 'H.', 'S.', 'T.', 'Z.', 'A.', 'D.', 'L.'];

export async function seedEcom(call: Api) {
  const owner = await signUp(call, { email: ECOM.email, password: ECOM.password, fullName: 'Lina K.', company: 'Demo Nova Store', edition: 'ecommerce', currency: 'DZD', locale: 'fr' });
  await call(owner, 'POST', '/api/admin/subscription/payments', { planId: 'growth', billingCycle: 'monthly', amount: 0, currency: 'DZD', method: 'test', reference: 'Persona seed — synthetic test subscription', paidAt: ymd(today()) });
  await call(owner, 'PUT', '/api/profile', { identity: { legalName: 'Demo Nova Store SARL', tradingName: 'Nova Store', country: 'Algérie', city: 'Alger', website: 'https://nova-store.example', staffCount: 6 },
    industry: 'Vente en ligne de produits grand public', businessModels: ['b2c', 'products', 'online'], productsServices: 'Gadgets audio et tech, beauté, maison et accessoires, vendus en ligne avec livraison et paiement à la livraison.',
    targetCustomers: 'Jeunes adultes urbains (18–35 ans) dans les grandes wilayas.', salesChannels: ['boutique en ligne', 'Instagram', 'TikTok', 'Facebook'], existingTools: ['plateforme e-commerce', 'Meta Ads', 'TikTok Ads', 'Excel'],
    objectives: [{ title: 'Améliorer la rentabilité par commande livrée' }, { title: 'Réduire les retours et échecs de livraison' }, { title: 'Rendre le marketing plus efficace' }] });
  const emp: Record<string, string> = {};
  for (const [n, t] of [['Sofiane R.', 'Confirmation des commandes'], ['Amel D.', 'Marketing & contenu'], ['Riad B.', 'Logistique'], ['Meriem S.', 'Service client'], ['Walid T.', 'Stock & préparation']] as const)
    emp[n] = (await call(owner, 'POST', '/api/employees', { fullName: n, jobTitle: t })).body.id;
  await addMember(call, owner, { email: ECOM.opsEmail, password: ECOM.opsPassword, fullName: 'Riad B.', roleKey: 'manager', employeeId: emp['Riad B.'] });
  await addMember(call, owner, { email: ECOM.mkEmail, password: ECOM.mkPassword, fullName: 'Amel D.', roleKey: 'analyst', employeeId: emp['Amel D.'] });
  const sup: Record<string, string> = {};
  for (const s of SUPPLIERS) sup[s.key] = (await call(owner, 'POST', '/api/suppliers', { name: s.name, category: s.category, paymentTermsDays: s.paymentTermsDays, leadTimeDays: s.leadTimeDays, contactName: s.contactName })).body.id;
  const pid: Record<string, string> = {};
  for (const p of PRODUCTS) pid[p.sku] = (await call(owner, 'POST', '/api/stock/products', { name: p.name, sku: p.sku, category: p.category, variant: p.variant ?? null, unitPrice: p.price, unitCost: p.cost, minStock: p.low ? 15 : 10, supplierId: sup[p.sup] })).body.id;
  const prov = {
    rapido: (await call(owner, 'POST', '/api/delivery/providers', { name: 'Rapido Colis', contact: 'support@rapido.example', codSupported: true, settlementDays: 7 })).body.id,
    eco: (await call(owner, 'POST', '/api/delivery/providers', { name: 'EcoLivraison', contact: 'pro@ecolivraison.example', codSupported: true, settlementDays: 10 })).body.id,
  };
  const R = prng(2202);

  const stats = await inTenant(owner, async (db) => {
    // customers
    const customers: { id: string; region: string }[] = [];
    for (let i = 0; i < 180; i++) {
      let x = R.next(), region = REGIONS[0][0];
      for (const [r, w] of REGIONS) { x -= w; if (x <= 0) { region = r; break; } }
      const c = await one(db, `INSERT INTO customers (tenant_id, name, phone, city, region, dedupe_key, synthetic) VALUES (app_tenant(), $1, $2, $3, $3, $4, true) RETURNING id`,
        [`${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}${i >= FIRST.length * LAST.length ? ` ${i}` : ''}`, `0${R.pick(['5', '6', '7'])}${String(10000000 + i * 7919).slice(0, 8)}`, region, `phone:seed${i}`]);
      customers.push({ id: c.id, region });
    }
    // money available 90 days ago
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'balance', 1450000, 'transfer', 'banque + caisse', 'Solde de départ', $1, $2, true)`, [iso(daysAgo(90, 6)), owner.userId]);
    // stock: opening + purchase orders
    const sim = new Map<string, number>();
    for (const p of PRODUCTS) {
      const q = p.slow ? 40 : p.low ? 70 : Math.round(p.weight * 9 + 20);
      await recordMovement(db, { productId: pid[p.sku], kind: 'opening', quantity: q, unitCost: p.cost, reason: 'Inventaire de départ', occurredAt: iso(daysAgo(90, 7)), userId: owner.userId, synthetic: true });
      sim.set(p.sku, q);
    }
    const po = async (skey: string, lines: { sku: string; qty: number; cost: number }[], orderedDaysAgo: number, receivedDaysAgo: number | null) => {
      const s = SUPPLIERS.find((x) => x.key === skey)!;
      const total = lines.reduce((a, l) => a + l.qty * l.cost, 0);
      const ordered = daysAgo(orderedDaysAgo, 11);
      const paid = s.paymentTermsDays === 0 || (receivedDaysAgo !== null && receivedDaysAgo > 30);
      const p = await one(db, `INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, received_at, total, paid_amount, due_date, created_by, synthetic)
        VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true) RETURNING id`,
        [sup[skey], `PO-${ymd(ordered).replace(/-/g, '')}-${skey.toUpperCase().slice(0, 3)}`, receivedDaysAgo === null ? 'ordered' : 'received', iso(ordered), ymd(new Date(ordered.getTime() + s.leadTimeDays * DAY)),
          receivedDaysAgo === null ? null : iso(daysAgo(receivedDaysAgo, 10)), total, paid ? total : 0, ymd(new Date(ordered.getTime() + s.paymentTermsDays * DAY)), owner.userId]);
      for (const l of lines) {
        await db.query(`INSERT INTO purchase_lines (tenant_id, purchase_id, product_id, quantity, unit_cost, received_qty) VALUES (app_tenant(), $1,$2,$3,$4,$5)`, [p.id, pid[l.sku], l.qty, l.cost, receivedDaysAgo === null ? 0 : l.qty]);
        if (receivedDaysAgo !== null) { await recordMovement(db, { productId: pid[l.sku], kind: 'in', quantity: l.qty, unitCost: l.cost, refType: 'purchase', refId: p.id, occurredAt: iso(daysAgo(receivedDaysAgo, 10)), userId: owner.userId, source: 'purchase', synthetic: true }); sim.set(l.sku, (sim.get(l.sku) ?? 0) + l.qty); await db.query(`UPDATE products SET unit_cost = $2 WHERE id = $1`, [pid[l.sku], l.cost]); }
      }
      if (paid) {
        await db.query(`INSERT INTO supplier_payments (tenant_id, purchase_id, amount, paid_at, method, created_by, synthetic) VALUES (app_tenant(), $1, $2, $3, 'transfer', $4, true)`, [p.id, total, iso(ordered), owner.userId]);
        await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, 'transfer', 'Paiement fournisseur', 'purchase', $2, $3, $4, true)`, [total, p.id, iso(ordered), owner.userId]);
      }
    };
    // campaigns, ad sets and daily reporting (synthetic platform data)
    const camp: Record<string, string> = {};
    for (const c of CAMPAIGNS) {
      camp[c.key] = (await one(db, `INSERT INTO campaigns (tenant_id, platform, external_id, name, objective, status, daily_budget, started_on, synthetic) VALUES (app_tenant(), $1, $2, $3, $4, 'active', $5, $6, true) RETURNING id`,
        [c.platform, `sbx-${c.key}`, c.name, c.objective, c.spend[1], ymd(daysAgo(90))])).id;
      for (const [i, aud] of (c.key === 'retarget' ? ['Visiteurs 30 j', 'Panier abandonné'] : ['18–34 ans, grandes villes', 'Intérêts : tech & beauté']).entries()) {
        const set = await one(db, `INSERT INTO ad_groups (tenant_id, campaign_id, level, external_id, name, audience, synthetic) VALUES (app_tenant(), $1, 'ad_set', $2, $3, $4, true) RETURNING id`, [camp[c.key], `sbx-${c.key}-s${i}`, aud, aud]);
        for (const [j, fmt] of ['reel', 'carousel'].entries()) await db.query(`INSERT INTO ad_groups (tenant_id, campaign_id, level, parent_id, external_id, name, format, hook, product_id, synthetic) VALUES (app_tenant(), $1, 'ad', $2, $3, $4, $5, $6, $7, true)`,
          [camp[c.key], set.id, `sbx-${c.key}-s${i}-a${j}`, `${fmt === 'reel' ? 'Vidéo' : 'Carrousel'} ${j + 1}`, fmt, fmt === 'reel' ? 'Regardez ça avant d’acheter' : 'Les 3 avantages', pid[c.skus[j % c.skus.length]]]);
      }
    }
    // organic Instagram content
    for (let i = 0; i < 12; i++) {
      const fmt = i % 3 === 2 ? 'post' : 'reel', reach = Math.round((fmt === 'reel' ? 11000 : 3800) * (0.7 + R.next() * 0.6));
      const p = R.pick(PRODUCTS.filter((x) => !x.slow));
      await db.query(`INSERT INTO content_posts (tenant_id, platform, external_id, format, caption, product_id, published_at, reach, impressions, views, likes, comments, shares, saves, synthetic) VALUES (app_tenant(), 'instagram', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true)`,
        [`sbx-ig-${i}`, fmt, `${p.name} — ${fmt === 'reel' ? 'démonstration en 15 secondes' : 'photo produit'}`, pid[p.sku], iso(daysAgo(85 - i * 7, 19)), reach, Math.round(reach * 1.5), fmt === 'reel' ? Math.round(reach * 2) : null,
          Math.round(reach * (fmt === 'reel' ? 0.055 : 0.03)), Math.round(reach * 0.004), Math.round(reach * (fmt === 'reel' ? 0.006 : 0.002)), Math.round(reach * (fmt === 'reel' ? 0.007 : 0.003))]);
    }

    let orders = 0;
    const lastOrder = new Map<string, number>();
    const counter = { n: 1000 };
    for (let d = 89; d >= 0; d--) {
      // replenishment (local suppliers quickly, imports with long lead time)
      for (const p of PRODUCTS.filter((x) => !x.slow)) {
        const s = sim.get(p.sku)!;
        if (p.low && d < 32) continue; // no reorder placed in time: these two will run short
        if (s < p.weight * 3) {
          const s2 = SUPPLIERS.find((x) => x.key === p.sup)!;
          const cost = p.sku === 'CUI-BLEN' && d < 45 ? 2450 : p.cost; // supplier price increase
          const arrive = Math.max(0, d - Math.min(s2.leadTimeDays, 6)); // imports partly pre-ordered
          await po(p.sup, [{ sku: p.sku, qty: Math.round(p.weight * 10), cost }], d, arrive === d ? d : null);
          if (arrive !== d) { /* received on arrival day below */ (sim as any)[`pending:${p.sku}`] = { at: arrive, qty: Math.round(p.weight * 10), cost }; }
        }
      }
      for (const p of PRODUCTS) {
        const pend = (sim as any)[`pending:${p.sku}`];
        if (pend && pend.at === d) {
          const last = await one(db, `SELECT pu.id FROM purchases pu JOIN purchase_lines pl ON pl.purchase_id = pu.id WHERE pl.product_id = $1 AND pu.status = 'ordered' ORDER BY pu.ordered_at DESC LIMIT 1`, [pid[p.sku]]);
          if (last) {
            await recordMovement(db, { productId: pid[p.sku], kind: 'in', quantity: pend.qty, unitCost: pend.cost, refType: 'purchase', refId: last.id, occurredAt: iso(daysAgo(d, 10)), userId: owner.userId, source: 'purchase', synthetic: true });
            await db.query(`UPDATE purchase_lines SET received_qty = quantity WHERE purchase_id = $1`, [last.id]);
            await db.query(`UPDATE purchases SET status = 'received', received_at = $2 WHERE id = $1`, [last.id, iso(daysAgo(d, 10))]);
            await db.query(`UPDATE products SET unit_cost = $2 WHERE id = $1`, [pid[p.sku], pend.cost]);
            sim.set(p.sku, sim.get(p.sku)! + pend.qty);
          }
          delete (sim as any)[`pending:${p.sku}`];
        }
      }
      // daily ad reporting and the orders it brings
      const day = daysAgo(d, 0);
      const plans: { campaign: string; cfg: (typeof CAMPAIGNS)[number] | null; n: number }[] = [];
      for (const c of CAMPAIGNS) {
        const ramp = c.key === 'broad' ? (d < 30 ? c.spend[1] : c.spend[0] + (c.spend[1] - c.spend[0]) * Math.max(0, (60 - d) / 30) * 0.35) : d < 30 ? c.spend[1] : c.spend[0];
        const spend = Math.round(ramp * (0.85 + R.next() * 0.3));
        const clicks = Math.round((spend / 1000) * c.cpk * (0.9 + R.next() * 0.2));
        const impressions = Math.round(clicks / (c.platform === 'tiktok' ? 0.011 : 0.018));
        // the broad audience converts worse as its budget grows (diminishing returns)
        const opk = c.key === 'broad' && d < 30 ? c.opk * 0.82 : c.opk;
        const n = R.poisson((spend / 1000) * opk);
        await db.query(`INSERT INTO ad_metrics (tenant_id, campaign_id, ad_group_id, day, spend, impressions, reach, clicks, video_views, reported_conversions, reported_revenue, source, synthetic) VALUES (app_tenant(), $1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, 'integration', true)`,
          [camp[c.key], ymd(day), spend, impressions, Math.round(impressions * 0.7), clicks, c.platform === 'tiktok' ? Math.round(impressions * 0.6) : Math.round(impressions * 0.25), Math.round(n * c.report * 10) / 10, Math.round(n * c.report * 3400)]);
        const sets = await many(db, `SELECT id FROM ad_groups WHERE campaign_id = $1 AND level = 'ad_set' ORDER BY name`, [camp[c.key]]);
        for (const [i, st] of sets.entries()) await db.query(`INSERT INTO ad_metrics (tenant_id, campaign_id, ad_group_id, day, spend, impressions, clicks, reported_conversions, source, synthetic) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, 'integration', true)`,
          [camp[c.key], st.id, ymd(day), Math.round(spend * (i ? 0.4 : 0.6)), Math.round(impressions * (i ? 0.4 : 0.6)), Math.round(clicks * (i ? 0.42 : 0.58)), Math.round(n * c.report * (i ? 0.4 : 0.6) * 10) / 10]);
        plans.push({ campaign: camp[c.key], cfg: c, n });
      }
      plans.push({ campaign: '', cfg: null, n: R.poisson(1.1) }); // direct / organic orders
      // weekly ad billing leaves the bank account
      if (day.getUTCDay() === 1) {
        const w = (await one(db, `SELECT coalesce(sum(spend),0)::float s FROM ad_metrics WHERE ad_group_id IS NULL AND day BETWEEN $1 AND $2`, [ymd(new Date(day.getTime() - 7 * DAY)), ymd(new Date(day.getTime() - DAY))])).s;
        if (w) await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, 'card', 'Facturation publicités (Meta / TikTok)', $2, $3, true)`, [w, iso(daysAgo(d, 9)), owner.userId]);
      }
      for (const pl of plans) for (let k = 0; k < pl.n; k++) {
        // a third of orders come from 40 regular customers; nobody orders twice within 3 days
        let c = R.chance(0.33) ? customers[R.int(0, 39)] : R.pick(customers);
        for (let t = 0; t < 5 && (lastOrder.get(c.id) ?? -99) > -(d + 3) && (lastOrder.get(c.id) ?? 99) < d + 3 && lastOrder.has(c.id); t++) c = R.pick(customers);
        lastOrder.set(c.id, d);
        const skus = pl.cfg ? [...pl.cfg.skus] : PRODUCTS.filter((x) => !x.slow).map((x) => x.sku);
        let sku = R.pick(skus);
        if ((sim.get(sku) ?? 0) < 1) sku = skus.find((s) => (sim.get(s) ?? 0) >= 1) ?? '';
        if (!sku) continue;
        const qty = sku === 'ACC-COQ' && R.chance(0.3) ? 2 : 1;
        sim.set(sku, sim.get(sku)! - qty);
        const at = new Date(day.getTime() + (9 + R.int(0, 13)) * 3600000 + R.int(0, 59) * 60000);
        const card = R.chance(0.13);
        const o = await createOrder(db, owner.userId, { channel: 'store', externalRef: `NV-${counter.n++}`, customerId: c.id, orderedAt: iso(at), paymentMethod: card ? 'card' : 'cod', shippingFee: 400,
          region: c.region, city: c.region, campaignId: pl.campaign || null, lines: [{ productId: pid[sku], quantity: qty }], synthetic: true });
        orders++;
        const cfg = pl.cfg;
        const age = (today().getTime() - at.getTime()) / DAY;
        const hours = (h: number) => iso(new Date(at.getTime() + h * 3600000));
        const P = PRODUCTS.find((x) => x.sku === sku)!;
        // confirmation call
        if (age < 0.6) { sim.set(sku, sim.get(sku)! + qty); continue; } // still new
        if (d === 3 && k === 0 && pl.cfg && ['broad', 'tt-orga'].includes(pl.cfg.key)) { sim.set(sku, sim.get(sku)! + qty); continue; } // two left unconfirmed for days
        const confirm = cfg ? cfg.confirm : 0.92;
        if (!R.chance(confirm)) { await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'cancelled', reason: R.pick(['Client injoignable', 'Annulée par le client', 'Commande en double', 'Délai trop long']), at: hours(R.int(4, 30)) }, true); sim.set(sku, sim.get(sku)! + qty); continue; }
        await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'confirmed', at: hours(R.int(1, 8)) }, true);
        if (age < 1.5) { sim.set(sku, sim.get(sku)! + qty); continue; }
        const east = ['Constantine', 'Sétif', 'Annaba'].includes(c.region);
        const provider = east && R.chance(0.75) ? prov.eco : prov.rapido;
        const shipCost = (P.heavy ? 700 : 450) + (provider === prov.eco ? 50 : 0);
        const shipAt = hours(R.int(20, 36));
        await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'shipped', providerId: provider, trackingNumber: `${provider === prov.eco ? 'ECO' : 'RPD'}${counter.n}${R.int(100, 999)}`, shippingCost: shipCost, expectedAt: ymd(new Date(new Date(shipAt).getTime() + (provider === prov.eco ? 6 : 4) * DAY)), at: shipAt }, true);
        const transit = provider === prov.eco ? R.int(3, 7) : R.int(2, 4);
        if (age < 1.5 + transit) continue; // in transit
        let failP = 0.05 + (cfg?.fail ?? 0);
        if (provider === prov.eco && c.region === 'Constantine') failP += 0.38;
        const doneAt = iso(new Date(new Date(shipAt).getTime() + transit * DAY));
        if (R.chance(failP)) { await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'returned', reason: R.pick(['Destinataire absent', 'Refus à la livraison', 'Adresse introuvable']), failedDelivery: true, at: doneAt }, true); continue; }
        await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'delivered', at: doneAt }, true);
        if (!card) {
          const short = provider === prov.rapido && R.chance(0.012) ? R.int(5, 10) * 100 : 0;
          await db.query(`UPDATE shipments SET cod_collected = cod_expected - $2, cod_collected_at = $3 WHERE order_id = $1`, [o.id, short, doneAt]);
          await db.query(`UPDATE orders SET payment_status = 'collected' WHERE id = $1`, [o.id]);
        }
        // customer returns after delivery (clustered on the hair brush)
        if (R.chance(P.returns ?? 0.015) && age > 1.5 + transit + 4) {
          const t = await one(db, `SELECT total FROM orders WHERE id = $1`, [o.id]);
          await transitionOrder(db, owner.userId, 'DZD', o.id, { to: 'returned', reason: P.returns ? 'Produit ne chauffe pas correctement' : 'Ne correspond pas à la description', refundAmount: Number(t.total) - 400, at: iso(new Date(new Date(doneAt).getTime() + 3 * DAY)) }, true);
          if (P.returns) await db.query(`INSERT INTO customer_feedback (tenant_id, customer_id, product_id, order_id, kind, rating, body, occurred_at, synthetic) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, true)`,
            [c.id, pid[sku], o.id, R.chance(0.5) ? 'complaint' : 'return', R.int(1, 2), R.pick(['La brosse chauffe mal', 'Câble défectueux', 'Ne lisse pas comme annoncé', 'S’est arrêtée après 2 jours']), iso(new Date(new Date(doneAt).getTime() + 2 * DAY))]);
        }
      }
      // monthly and weekly operating costs
      const dom = day.getUTCDate();
      const exp = async (category: string, description: string, amount: number, method: string, recurring: string | null = null) => {
        const e = await one(db, `INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, paid_at, payment_method, recurring, created_by, dedupe_key, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,'DZD',$1,$5,$6,$7,$8, true) RETURNING id`,
          [iso(daysAgo(d, 10)), category, description, amount, method, recurring, owner.userId, `seed:${description}:${d}`]);
        await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, $2, $3, 'expense', $4, $5, $6, true)`, [amount, method, description, e.id, iso(daysAgo(d, 10)), owner.userId]);
      };
      if (dom === 1) { await exp('rent', 'Loyer entrepôt', 40000, 'transfer', 'monthly'); await exp('software', 'Abonnement plateforme e-commerce', 6500, 'card', 'monthly'); }
      if (dom === 27) await exp('wages', 'Salaires équipe (5)', 215000, 'transfer', 'monthly');
      if (day.getUTCDay() === 0) await exp('supplies', 'Emballages et étiquettes', 4500 + R.int(0, 2000), 'cash');
    }

    // COD settlements: couriers transfer collected cash minus their delivery fees.
    for (const [key, id, every, lag] of [['rapido', prov.rapido, 7, 15], ['eco', prov.eco, 7, 12]] as const) {
      for (let end = 88; end >= lag; end -= every) {
        const ships = await many(db, `SELECT s.id, coalesce(s.cod_collected, s.cod_expected)::float AS amt, s.shipping_cost::float AS fee FROM shipments s JOIN orders o ON o.id = s.order_id
          WHERE s.provider_id = $1 AND s.status = 'delivered' AND o.payment_method = 'cod' AND s.settlement_id IS NULL AND s.delivered_at < $2`, [id, iso(daysAgo(end))]);
        if (!ships.length) continue;
        const failedFees = (await one(db, `SELECT coalesce(sum(shipping_cost),0)::float f FROM shipments WHERE provider_id = $1 AND status IN ('failed','returned') AND shipped_at < $2 AND shipped_at >= $3`, [id, iso(daysAgo(end)), iso(daysAgo(end + every))])).f;
        const fees = ships.reduce((a, s) => a + s.fee, 0) + failedFees;
        const reported = Math.round(ships.reduce((a, s) => a + s.amt, 0) - fees);
        const gap = key === 'rapido' && end === lag + every * 1 ? 4500 : 0; // one transfer arrived short
        const st = await one(db, `INSERT INTO cod_settlements (tenant_id, provider_id, reference, settled_at, amount_reported, amount_received, fees, status, created_by, synthetic) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING id`,
          [id, `${key.toUpperCase()}-${ymd(daysAgo(end - 2)).replace(/-/g, '')}`, ymd(daysAgo(end - 2)), reported, reported - gap, fees, gap ? 'discrepancy' : 'reconciled', owner.userId]);
        await db.query(`UPDATE shipments SET settlement_id = $1 WHERE id = ANY($2::uuid[])`, [st.id, ships.map((s) => s.id)]);
        if (!gap) await db.query(`UPDATE orders SET payment_status = 'paid' WHERE id IN (SELECT order_id FROM shipments WHERE settlement_id = $1)`, [st.id]);
        await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'in', $1, 'transfer', 'banque', 'Reversement COD', 'cod_settlement', $2, $3, $4, true)`,
          [reported - gap, st.id, iso(daysAgo(end - 2, 11)), owner.userId]);
      }
    }
    for (const sku of ['CUI-BLEN', 'MAI-DIFF']) {
      const r = await one(db, `SELECT (-coalesce(sum(quantity) FILTER (WHERE kind = 'sale' AND occurred_at >= now() - interval '30 days'),0) / 30)::float AS rate, coalesce(sum(quantity),0)::float AS onhand FROM stock_movements WHERE product_id = $1`, [pid[sku]]);
      const target = Math.max(3, Math.round(r.rate * 9));
      if (target !== r.onhand) await recordMovement(db, { productId: pid[sku], kind: target > r.onhand ? 'in' : 'out', quantity: Math.abs(target - r.onhand), unitCost: sku === 'CUI-BLEN' ? 2450 : 1300, reason: target > r.onhand ? 'Réception partielle' : 'Correction après inventaire', occurredAt: iso(daysAgo(5, 10)), userId: owner.userId, synthetic: true });
    }
    // the two low-stock products: an import order is on the way but arrives after stock runs out
    for (const sku of ['CUI-BLEN', 'MAI-DIFF']) await po('shenzhen', [{ sku, qty: 60, cost: sku === 'CUI-BLEN' ? 2450 : 1300 }], 6, null);
    // sandbox connections (clearly labelled), one of them stale
    const conn = async (provider: string, account: string, lastOk: Date, status = 'connected', err: string | null = null) => {
      const c = await one(db, `INSERT INTO integration_connections (tenant_id, provider_id, status, scopes, data_types, can_read, can_write, created_by, mapping_version, external_account, last_sync_at, last_success_at, last_error, consecutive_failures, cursor, sync_interval_minutes)
        VALUES (app_tenant(), $1, $2, '{sandbox:read}', '{}', true, false, $3, 'sandbox-1', $4, $5, $6, $7, $8, $9, 360) RETURNING id`,
        [provider, status, owner.userId, `Sandbox — ${account}`, iso(new Date()), iso(lastOk), err, err ? 4 : 0, JSON.stringify({ lastDay: ymd(lastOk) })]);
      for (let i = 6; i >= 0; i--) await db.query(`INSERT INTO sync_runs (tenant_id, connection_id, kind, status, stats, error, started_at, finished_at) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $6)`,
        [c.id, i === 6 ? 'initial' : 'incremental', err && i < 4 ? 'failed' : 'succeeded', JSON.stringify({ note: 'synthetic' }), err && i < 4 ? err : null, iso(new Date(lastOk.getTime() - (err && i < 4 ? -((4 - i) * 0.4) : i * 0.5) * DAY))]);
      if (['sandbox_store', 'sandbox_delivery'].includes(provider)) await db.query(`UPDATE delivery_providers SET connection_id = $1 WHERE name = 'Rapido Colis' AND $2 = 'sandbox_delivery'`, [c.id, provider]);
      return c.id;
    };
    const storeConn = await conn('sandbox_store', 'Nova Store (boutique de démonstration)', daysAgo(0, 6));
    await db.query(`UPDATE orders SET connection_id = $1, channel = 'sandbox_store' WHERE channel = 'store'`, [storeConn]);
    await conn('sandbox_meta_ads', 'Nova Store — compte publicitaire', daysAgo(0, 5));
    await conn('sandbox_tiktok_ads', 'Nova Store — TikTok Ads', daysAgo(6, 4), 'error', 'Access token expired — reconnect the account');
    await conn('sandbox_meta', 'Nova Store — Instagram', daysAgo(0, 5));
    await conn('sandbox_delivery', 'Rapido Colis — API suivi', daysAgo(0, 7));
    // team tasks
    const due = (n: number) => iso(new Date(today().getTime() + n * DAY + 17 * 3600000));
    await createTask(db, { title: 'Rappeler les commandes non confirmées depuis 48 h', expectedOutcome: 'Chaque commande confirmée ou annulée avec motif', assigneeEmployeeId: emp['Sofiane R.'], dueAt: due(0), priority: 'high', relatedType: 'order' }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Réclamer le reversement COD manquant à Rapido Colis', expectedOutcome: 'Relevé de reversement reçu et rapproché', assigneeEmployeeId: emp['Riad B.'], dueAt: due(2), priority: 'high' }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Comparer un 2e transporteur pour Constantine', expectedOutcome: 'Devis et délais de 2 transporteurs', assigneeEmployeeId: emp['Riad B.'], dueAt: due(5), priority: 'medium' }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Nouvelles vidéos pour la campagne Retargeting', expectedOutcome: '3 vidéos prêtes', assigneeEmployeeId: emp['Amel D.'], dueAt: due(4), priority: 'medium', relatedType: 'campaign', relatedId: camp['retarget'] }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Contrôle qualité du lot de brosses lissantes', expectedOutcome: '10 brosses testées, résultat noté', assigneeEmployeeId: emp['Walid T.'], dueAt: due(1), priority: 'high' }, { userId: owner.userId, aiJobId: null });
    return { orders };
  });
  // marketing plan + content drafted through the real endpoints (template mode without an AI key)
  const plan = (await call(owner, 'POST', '/api/marketing/plans', { name: 'Ramadan — packs organisateur + coque', objective: 'sales', productIds: [pid['BEA-ORGA'], pid['ACC-COQ']], audience: 'Femmes 20–35 ans, grandes villes', angle: 'Cadeau pratique à petit prix', channels: ['instagram', 'tiktok'], budget: 60000, startsOn: ymd(new Date(today().getTime() + 10 * DAY)), endsOn: ymd(new Date(today().getTime() + 40 * DAY)), kpiTargets: { delivered_orders: 120, contribution_per_order: 600 } })).body;
  await call(owner, 'POST', '/api/marketing/content/generate', { productId: pid['BEA-ORGA'], kinds: ['hook', 'caption', 'reel_concept', 'video_script'], language: 'fr', platform: 'instagram', audience: 'femmes 20–35 ans', planId: plan.id, variants: 2 });
  await call(owner, 'POST', '/api/marketing/content/generate', { productId: pid['BEA-ORGA'], kinds: ['caption', 'ad_copy'], language: 'dz', platform: 'tiktok', planId: plan.id });
  return { owner, stats };
}

export async function ecomVolumes(db: Db) {
  return (await many(db, `SELECT (SELECT count(*) FROM products)::int AS products, (SELECT count(*) FROM orders)::int AS orders, (SELECT count(*) FROM orders WHERE status = 'delivered')::int AS delivered,
    (SELECT count(*) FROM shipments)::int AS shipments, (SELECT count(*) FROM customers)::int AS customers, (SELECT count(*) FROM campaigns)::int AS campaigns, (SELECT count(*) FROM ad_metrics)::int AS ad_metric_rows,
    (SELECT count(*) FROM content_posts)::int AS posts, (SELECT count(*) FROM cod_settlements)::int AS cod_settlements, (SELECT count(*) FROM suppliers)::int AS suppliers, (SELECT count(*) FROM purchases)::int AS purchases`))[0];
}
