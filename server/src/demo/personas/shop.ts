import type { Db } from '../../db/pool.js';
import { many, one } from '../../db/pool.js';
import { createTask } from '../../team/tasks.js';
import { recordSale } from '../../modules/stock-sales.js';
import { recordMovement } from '../../ops/stock.js';
import { type Api, addMember, daysAgo, inTenant, iso, prng, type Session, signUp, today, ymd, DAY } from './common.js';

/**
 * Physical Shop persona — Demo Corner Market, Algiers. Manual-first, cash-first, 90 days.
 * Built-in scenarios (spec §3.3): 3 fast products near minimum, 2 slow movers, 2 weak margins,
 * 1 supplier price rise, 1 count discrepancy awaiting review, 2 complementary products, 1 expiring batch.
 */
export const SHOP = { email: 'shop.owner@ignite3.test', password: 'TestOnly-Shop-2026!', staffEmail: 'shop.staff@ignite3.test', staffPassword: 'TestOnly-ShopStaff-2026!' };

const SUPPLIERS = [
  { key: 'baraka', name: 'Sarl El Baraka Distribution', contactName: 'Hamid', phone: '0550 11 22 33', category: 'Grossiste alimentaire', paymentTermsDays: 30, leadTimeDays: 2, delay: 0 },
  { key: 'benali', name: 'Grossiste Benali', contactName: 'M. Benali', phone: '0661 44 55 66', category: 'Huiles & épicerie', paymentTermsDays: 15, leadTimeDays: 3, delay: 0 },
  { key: 'djurdjura', name: 'Laiterie Distribution Centre', contactName: 'Nassima', phone: '0770 12 34 56', category: 'Produits laitiers', paymentTermsDays: 7, leadTimeDays: 2, delay: 0.45 },
  { key: 'saidi', name: 'Alimentation Générale Saidi', contactName: 'Rachid Saidi', phone: '0555 98 76 54', category: 'Grossiste alimentaire', paymentTermsDays: 30, leadTimeDays: 2, delay: 0 },
];
type P = { name: string; sku: string; category: string; cost: number; price: number; min: number; sup: string; demand: number; expiry?: boolean; slow?: boolean; hold?: number };
const PRODUCTS: P[] = [
  { name: 'Eau minérale 1,5 L', sku: 'BV-EAU15', category: 'Boissons', cost: 30, price: 45, min: 70, sup: 'baraka', demand: 14, hold: 4.5 },
  { name: 'Boisson gazeuse 1 L', sku: 'BV-SODA1', category: 'Boissons', cost: 88, price: 130, min: 40, sup: 'baraka', demand: 8, hold: 4.5 },
  { name: 'Jus d’orange 1 L', sku: 'BV-JUS1', category: 'Boissons', cost: 110, price: 150, min: 10, sup: 'baraka', demand: 3.5 },
  { name: 'Café moulu 250 g', sku: 'PT-CAFE', category: 'Épicerie', cost: 290, price: 380, min: 8, sup: 'saidi', demand: 2.5 },
  { name: 'Lait UHT 1 L', sku: 'LT-LAIT1', category: 'Produits laitiers', cost: 105, price: 120, min: 90, sup: 'djurdjura', demand: 18, hold: 4.5 },
  { name: 'Yaourt nature x4', sku: 'LT-YAO4', category: 'Produits laitiers', cost: 118, price: 160, min: 12, sup: 'djurdjura', demand: 4.5, expiry: true },
  { name: 'Fromage portions x8', sku: 'LT-FROM8', category: 'Produits laitiers', cost: 215, price: 290, min: 8, sup: 'djurdjura', demand: 2.5 },
  { name: 'Beurre 250 g', sku: 'LT-BEUR', category: 'Produits laitiers', cost: 330, price: 380, min: 6, sup: 'djurdjura', demand: 2 },
  { name: 'Semoule fine 1 kg', sku: 'PT-SEM1', category: 'Épicerie', cost: 112, price: 140, min: 20, sup: 'saidi', demand: 6 },
  { name: 'Huile de table 1 L', sku: 'PT-HUIL1', category: 'Épicerie', cost: 250, price: 330, min: 15, sup: 'benali', demand: 5 },
  { name: 'Sucre 1 kg', sku: 'PT-SUC1', category: 'Épicerie', cost: 98, price: 125, min: 15, sup: 'saidi', demand: 4 },
  { name: 'Pâtes 500 g', sku: 'PT-PAT5', category: 'Épicerie', cost: 58, price: 85, min: 20, sup: 'saidi', demand: 5 },
  { name: 'Lentilles 1 kg', sku: 'PT-LENT', category: 'Épicerie', cost: 205, price: 270, min: 6, sup: 'benali', demand: 1.5 },
  { name: 'Concentré de tomate 400 g', sku: 'PT-TOM4', category: 'Épicerie', cost: 68, price: 100, min: 15, sup: 'benali', demand: 4 },
  { name: 'Chips 100 g', sku: 'SN-CHIP', category: 'Snacks', cost: 58, price: 90, min: 20, sup: 'baraka', demand: 5.5 },
  { name: 'Biscuits chocolat', sku: 'SN-BISC', category: 'Snacks', cost: 48, price: 75, min: 20, sup: 'baraka', demand: 6.5 },
  { name: 'Lessive poudre 4 kg', sku: 'HH-LESS4', category: 'Entretien', cost: 950, price: 1250, min: 3, sup: 'saidi', demand: 0, slow: true },
  { name: 'Désodorisant intérieur', sku: 'HH-DESO', category: 'Entretien', cost: 280, price: 390, min: 3, sup: 'saidi', demand: 0, slow: true },
];

export async function seedShop(call: Api) {
  const owner = await signUp(call, { email: SHOP.email, password: SHOP.password, fullName: 'Samir B.', company: 'Demo Corner Market', edition: 'shop', currency: 'DZD', locale: 'fr' });
  await call(owner, 'POST', '/api/admin/subscription/payments', { planId: 'growth', billingCycle: 'monthly', amount: 0, currency: 'DZD', method: 'test', reference: 'Persona seed — synthetic test subscription', paidAt: ymd(today()) });
  await call(owner, 'PUT', '/api/profile', { identity: { legalName: 'Demo Corner Market', tradingName: 'Corner Market', country: 'Algérie', city: 'Alger', openingHours: 'Samedi–jeudi 7h–21h, vendredi 14h–21h', staffCount: 3 },
    industry: 'Épicerie de quartier / supérette', businessModels: ['b2c', 'products'], productsServices: 'Épicerie, produits laitiers, boissons, snacks et produits d’entretien du quotidien.',
    targetCustomers: 'Habitants du quartier, passage, quelques clients réguliers qui achètent à crédit.', salesChannels: ['boutique'], existingTools: ['cahier', 'Excel'],
    objectives: [{ title: 'Mieux gérer le stock (moins de ruptures)', metric: 'stock' }, { title: 'Protéger les marges' }, { title: 'Augmenter les achats répétés' }] });
  const staff: Record<string, string> = {};
  for (const [name, title] of [['Karima H.', 'Caissière'], ['Yacine M.', 'Magasinier'], ['Nadir T.', 'Vendeur']] as const)
    staff[name] = (await call(owner, 'POST', '/api/employees', { fullName: name, jobTitle: title })).body.id;
  await addMember(call, owner, { email: SHOP.staffEmail, password: SHOP.staffPassword, fullName: 'Yacine M.', roleKey: 'employee', employeeId: staff['Yacine M.'] });
  const sup: Record<string, string> = {};
  for (const s of SUPPLIERS) sup[s.key] = (await call(owner, 'POST', '/api/suppliers', { name: s.name, contactName: s.contactName, phone: s.phone, category: s.category, paymentTermsDays: s.paymentTermsDays, leadTimeDays: s.leadTimeDays })).body.id;
  const pid: Record<string, string> = {};
  for (const p of PRODUCTS) pid[p.sku] = (await call(owner, 'POST', '/api/stock/products', { name: p.name, sku: p.sku, category: p.category, unitPrice: p.price, unitCost: p.cost, minStock: p.min, supplierId: sup[p.sup], tracksExpiry: !!p.expiry })).body.id;
  const customers: string[] = [];
  for (const [i, n] of ['Mme Bouzid', 'M. Ferhat', 'Famille Larbi', 'Mme Kaci', 'M. Hadj', 'Mme Zerrouki', 'M. Belkacem', 'Mme Amrani', 'M. Djebbar', 'Mme Ouali', 'M. Sahraoui', 'Mme Mebarki'].entries())
    customers.push((await call(owner, 'POST', '/api/customers', { name: n, phone: `0550 00 ${String(10 + i).padStart(2, '0')} ${String(30 + i * 3).padStart(2, '0')}`, city: 'Alger' })).body.id);

  const R = prng(1101);
  const stats = await inTenant(owner, async (db) => {
    const sim = new Map<string, number>();
    const prices = new Map(PRODUCTS.map((p) => [p.sku, p.cost]));
    // money available 90 days ago (cash drawer + bank account), from the owner's notebook
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'balance', 380000, 'cash', 'caisse + banque', 'Solde de départ (caisse et compte)', $1, $2, true)`, [iso(daysAgo(90, 6)), owner.userId]);
    // opening stock 90 days ago (from the first inventory sheet)
    for (const p of PRODUCTS) {
      const q = p.slow ? (p.sku === 'HH-LESS4' ? 40 : 30) : Math.round(p.demand * 20 + p.min);
      await recordMovement(db, { productId: pid[p.sku], kind: 'opening', quantity: q, unitCost: p.cost, reason: 'Inventaire de départ', occurredAt: iso(daysAgo(90, 7)), userId: owner.userId, synthetic: true });
      sim.set(p.sku, q);
    }
    const pending: { at: number; supplier: string; lines: { sku: string; qty: number; cost: number; expires?: string }[]; purchaseId: string; ordered: number }[] = [];
    const onOrder = new Set<string>();
    const weights = PRODUCTS.filter((p) => !p.slow);
    const totalW = weights.reduce((a, p) => a + p.demand, 0);
    let sales = 0, purchases = 0;
    const sold = new Map<string, number[]>(); // units sold per day, newest last
    const rateOf = (p: P) => { const a = (sold.get(p.sku) ?? []).slice(-14); const n = a.length; return n >= 7 ? a.reduce((x, y) => x + (y ?? 0), 0) / n : p.demand * 2; };
    const loyal = customers.slice(0, 4), occasional = customers.slice(4);

    for (let d = 89; d >= 0; d--) {
      const date = daysAgo(d, 0);
      // 1) deliveries arriving today
      for (const po of pending.filter((x) => x.at === d)) {
        for (const l of po.lines) {
          await recordMovement(db, { productId: pid[l.sku], kind: 'in', quantity: l.qty, unitCost: l.cost, reason: 'Réception fournisseur', refType: 'purchase', refId: po.purchaseId, expiresOn: l.expires ?? null, occurredAt: iso(daysAgo(d, 8)), userId: owner.userId, source: 'purchase', synthetic: true });
          await db.query(`UPDATE purchase_lines SET received_qty = quantity WHERE purchase_id = $1 AND product_id = $2`, [po.purchaseId, pid[l.sku]]);
          await db.query(`UPDATE products SET unit_cost = $2 WHERE id = $1`, [pid[l.sku], l.cost]);
          sim.set(l.sku, (sim.get(l.sku) ?? 0) + l.qty); onOrder.delete(l.sku);
        }
        await db.query(`UPDATE purchases SET status = 'received', received_at = $2 WHERE id = $1`, [po.purchaseId, iso(daysAgo(d, 8))]);
      }
      pending.splice(0, pending.length, ...pending.filter((x) => x.at !== d));
      // 2) the day's sales — Friday is short (afternoon only), Thursday and Saturday are busy
      const dow = date.getUTCDay();
      const nTx = Math.round((dow === 5 ? 24 : dow === 4 || dow === 6 ? 50 : 42) * (0.9 + R.next() * 0.2));
      if (d === 41 || d === 23) {
        // Two busy days the owner only noted the till total
        await db.query(`INSERT INTO transactions (tenant_id, occurred_at, channel, total_amount, currency, payment_method, entry_mode, created_by, dedupe_key, original, synthetic) VALUES (app_tenant(), $1, 'shop', $2, 'DZD', 'cash', 'daily_total', $3, $4, '{"note":"Total du jour (ticket de caisse)"}', true)`,
          [iso(daysAgo(d, 20)), 9800 + R.int(0, 1800), owner.userId, `daily:seed:${d}`]);
        continue;
      }
      for (let i = 0; i < nTx; i++) {
        const lines: { productId: string; quantity: number; sku: string }[] = [];
        const u = R.next(); const nl = u < 0.33 ? 1 : u < 0.68 ? 2 : u < 0.9 ? 3 : 4;
        for (let k = 0; k < nl; k++) {
          let x = R.next() * totalW, p = weights[0];
          for (const w of weights) { x -= w.demand; if (x <= 0) { p = w; break; } }
          if (lines.some((l) => l.sku === p.sku)) continue;
          const q = p.demand > 8 ? R.int(1, 4) : p.demand > 3 ? R.int(1, 2) : 1;
          lines.push({ productId: pid[p.sku], quantity: q, sku: p.sku });
          if (p.sku === 'SN-CHIP' && R.chance(0.6) && !lines.some((l) => l.sku === 'BV-SODA1')) lines.push({ productId: pid['BV-SODA1'], quantity: 1, sku: 'BV-SODA1' });
          if (p.sku === 'PT-CAFE' && R.chance(0.45) && !lines.some((l) => l.sku === 'PT-SUC1')) lines.push({ productId: pid['PT-SUC1'], quantity: 1, sku: 'PT-SUC1' });
        }
        // slow movers: a few sales in the first weeks only
        if (d > 64 && R.chance(0.012)) lines.push({ productId: pid[R.chance(0.5) ? 'HH-LESS4' : 'HH-DESO'], quantity: 1, sku: R.chance(0.5) ? 'HH-LESS4' : 'HH-DESO' });
        const ok = lines.filter((l) => (sim.get(l.sku) ?? 0) >= l.quantity);
        if (!ok.length) continue;
        for (const l of ok) { sim.set(l.sku, sim.get(l.sku)! - l.quantity); const a = sold.get(l.sku) ?? []; a[89 - d] = (a[89 - d] ?? 0) + l.quantity; sold.set(l.sku, a); }
        const cust = R.chance(0.09) ? (R.chance(0.6) ? R.pick(loyal) : R.pick(occasional)) : null;
        const method = R.chance(0.86) ? 'cash' : R.chance(0.7) ? 'card' : 'credit';
        await recordSale(db, { userId: owner.userId, currency: 'DZD' }, { occurredAt: iso(new Date(date.getTime() + (8 + Math.floor((i / nTx) * 12)) * 3600000 + R.int(0, 50) * 60000)), paymentMethod: method,
          customerId: cust, lines: ok.map(({ productId, quantity }) => ({ productId, quantity })), discount: R.chance(0.03) ? 10 : 0, synthetic: true });
        sales++;
      }
      // 3) reordering when stock runs low (the owner's habit: order two weeks of sales)
      const bySup = new Map<string, { sku: string; qty: number; cost: number; expires?: string }[]>();
      for (const p of PRODUCTS.filter((x) => !x.slow)) {
        const s = sim.get(p.sku)!;
        let qty: number;
        if (p.hold && d <= 20) {
          // The owner placed a last order two weeks ago and has not reordered since: these three run down towards their minimum.
          if (d !== 14) continue;
          const incoming = pending.flatMap((x) => x.lines).filter((l) => l.sku === p.sku).reduce((a, l) => a + l.qty, 0);
          const rate = (sold.get(p.sku) ?? []).slice(-14).reduce((a, x) => a + (x ?? 0), 0) / 14;
          qty = Math.round(rate * (14 + p.hold)) - s - incoming;
          await db.query(`UPDATE products SET min_stock = $2 WHERE id = $1`, [pid[p.sku], Math.round(rate * (p.hold + 1))]);
        } else {
          if (onOrder.has(p.sku)) continue;
          if (s > p.min + rateOf(p) * 5) continue;
          qty = Math.round(rateOf(p) * 14 + p.min - s);
        }
        if (qty <= 0) continue;
        let cost = p.cost;
        if (p.sku === 'PT-HUIL1' && d < 32) cost = 290; // supplier price increase (+16%)
        if (p.sku === 'LT-YAO4') qty = Math.round(p.demand * 7);
        const list = bySup.get(p.sup) ?? []; list.push({ sku: p.sku, qty, cost }); bySup.set(p.sup, list);
      }
      for (const [skey, lines] of bySup) {
        const s = SUPPLIERS.find((x) => x.key === skey)!;
        const late = R.chance(s.delay) ? R.int(2, 3) : 0;
        const arrive = Math.max(0, d - s.leadTimeDays - late);
        for (const l of lines) if (PRODUCTS.find((p) => p.sku === l.sku)?.expiry) l.expires = ymd(new Date(daysAgo(arrive).getTime() + 21 * DAY));
        const total = lines.reduce((a, l) => a + l.qty * l.cost, 0);
        const ordered = daysAgo(d, 19);
        const unpaid = d < 12 && skey !== 'saidi';
        const po = await one(db, `INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, total, paid_amount, due_date, created_by, synthetic)
          VALUES (app_tenant(), $1, $2, 'ordered', $3, $4, $5, $6, $7, $8, true) RETURNING id`,
          [sup[skey], `BC-${ymd(ordered).replace(/-/g, '')}-${skey.slice(0, 3).toUpperCase()}`, iso(ordered), ymd(daysAgo(d - s.leadTimeDays)), total, unpaid ? 0 : total, ymd(new Date(ordered.getTime() + s.paymentTermsDays * DAY)), owner.userId]);
        for (const l of lines) await db.query(`INSERT INTO purchase_lines (tenant_id, purchase_id, product_id, quantity, unit_cost, expires_on) VALUES (app_tenant(), $1,$2,$3,$4,$5)`, [po.id, pid[l.sku], l.qty, l.cost, l.expires ?? null]);
        if (!unpaid) {
          const method = skey === 'djurdjura' ? 'cash' : 'transfer';
          await db.query(`INSERT INTO supplier_payments (tenant_id, purchase_id, amount, paid_at, method, created_by, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5, true)`, [po.id, total, iso(daysAgo(arrive, 9)), method, owner.userId]);
          await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, $2, 'Paiement fournisseur', 'purchase', $3, $4, $5, true)`, [total, method, po.id, iso(daysAgo(arrive, 9)), owner.userId]);
        }
        for (const l of lines) onOrder.add(l.sku);
        if (arrive === d) pending.push({ at: d, supplier: skey, lines, purchaseId: po.id, ordered: d }); // same-day delivery handled next loop pass
        else pending.push({ at: arrive, supplier: skey, lines, purchaseId: po.id, ordered: d });
        purchases++;
      }
      // deliveries due today from orders placed today (lead 0) are received immediately
      for (const po of pending.filter((x) => x.at === d)) {
        for (const l of po.lines) { await recordMovement(db, { productId: pid[l.sku], kind: 'in', quantity: l.qty, unitCost: l.cost, refType: 'purchase', refId: po.purchaseId, expiresOn: l.expires ?? null, occurredAt: iso(daysAgo(d, 20)), userId: owner.userId, source: 'purchase', synthetic: true }); sim.set(l.sku, sim.get(l.sku)! + l.qty); onOrder.delete(l.sku); }
        await db.query(`UPDATE purchase_lines SET received_qty = quantity WHERE purchase_id = $1`, [po.purchaseId]);
        await db.query(`UPDATE purchases SET status = 'received', received_at = $2 WHERE id = $1`, [po.purchaseId, iso(daysAgo(d, 20))]);
      }
      pending.splice(0, pending.length, ...pending.filter((x) => x.at !== d));
      // 4) expenses: rent on the 1st, utilities on the 10th, wages at month end, small costs weekly
      const dom = date.getUTCDate();
      const exp = async (category: string, description: string, amount: number, method: string, recurring: string | null = null) => {
        const e = await one(db, `INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, paid_at, payment_method, recurring, created_by, dedupe_key, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,'DZD',$1,$5,$6,$7,$8, true) RETURNING id`,
          [iso(daysAgo(d, 10)), category, description, amount, method, recurring, owner.userId, `seed:${category}:${description}:${d}`]);
        await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, $2, $3, 'expense', $4, $5, $6, true)`, [amount, method, description, e.id, iso(daysAgo(d, 10)), owner.userId]);
      };
      if (dom === 1) await exp('rent', 'Loyer du local', 45000, 'transfer', 'monthly');
      if (dom === 10) { await exp('utilities', 'Électricité', 8200 + R.int(0, 1500), 'cash', 'monthly'); await exp('utilities', 'Eau', 2400, 'cash', 'monthly'); }
      if (dom === 28) await exp('wages', 'Salaires (3 employés)', 84000, 'cash', 'monthly');
      if (dow === 0) { await exp('supplies', 'Sacs et emballages', 1200 + R.int(0, 600), 'cash'); await exp('transport', 'Transport marchandises', 1800 + R.int(0, 700), 'cash'); }
    }
    // The three fast movers the owner stopped reordering end near their minimum: about 4 days of sales left.
    for (const p of PRODUCTS.filter((x) => x.hold)) {
      const rate = (sold.get(p.sku) ?? []).slice(-14).reduce((a, x) => a + (x ?? 0), 0) / 14;
      const onhand = (await one(db, `SELECT coalesce(sum(quantity),0)::float q FROM stock_movements WHERE product_id = $1`, [pid[p.sku]])).q;
      const target = Math.round(rate * 4.2);
      await db.query(`UPDATE products SET min_stock = $2 WHERE id = $1`, [pid[p.sku], Math.round(rate * 5)]);
      if (target !== onhand) await recordMovement(db, { productId: pid[p.sku], kind: target > onhand ? 'in' : 'out', quantity: Math.abs(target - onhand), unitCost: p.cost, reason: target > onhand ? 'Réception fournisseur' : 'Casse', occurredAt: iso(daysAgo(2, 9)), userId: owner.userId, source: 'purchase', synthetic: true });
    }
    // next rent is a known upcoming obligation
    const next1 = new Date(Date.UTC(today().getUTCFullYear(), today().getUTCMonth() + 1, 1));
    await db.query(`INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, due_date, recurring, created_by, dedupe_key, synthetic) VALUES (app_tenant(), $1, 'rent', 'Loyer du local', 45000, 'DZD', $2, 'monthly', $3, 'seed:rent:next', true)`, [iso(next1), ymd(next1), owner.userId]);
    // last evening's cash count matches the records
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'count', 41250, 'cash', 'Comptage caisse du soir (fond de caisse + recette)', $1, $2, true)`, [iso(daysAgo(1, 21)), owner.userId]);
    // yoghurt: the latest batch expires in a few days
    // yoghurt keeps 30 days; the latest delivery came short-dated (expires in 5 days)
    await db.query(`UPDATE stock_movements SET expires_on = occurred_at::date + 30 WHERE product_id = $1 AND kind IN ('in','opening')`, [pid['LT-YAO4']]);
    await db.query(`UPDATE stock_movements SET expires_on = current_date + 5 WHERE id = (SELECT id FROM stock_movements WHERE product_id = $1 AND kind = 'in' ORDER BY occurred_at DESC LIMIT 1)`, [pid['LT-YAO4']]);
    await db.query(`UPDATE purchase_lines SET expires_on = current_date + 5 WHERE id = (SELECT pl.id FROM purchase_lines pl JOIN purchases pu ON pu.id = pl.purchase_id WHERE pl.product_id = $1 AND pu.status = 'received' ORDER BY pu.received_at DESC LIMIT 1)`, [pid['LT-YAO4']]);
    // a pending purchase for the milk (expected tomorrow) — the run-down is real but a delivery is coming
    const pq = await one(db, `INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, total, due_date, created_by, synthetic) VALUES (app_tenant(), $1, 'BC-ATTENTE-LAIT', 'ordered', $2, current_date + 2, $3, current_date + 9, $4, true) RETURNING id`,
      [sup['djurdjura'], iso(daysAgo(0, 9)), 18 * 14 * 105, owner.userId]);
    await db.query(`INSERT INTO purchase_lines (tenant_id, purchase_id, product_id, quantity, unit_cost) VALUES (app_tenant(), $1, $2, $3, 105)`, [pq.id, pid['LT-LAIT1'], 18 * 14]);
    // physical count of tomato paste found fewer units than recorded — awaiting the owner's review
    const rec = (await one(db, `SELECT coalesce(sum(quantity),0)::float q FROM stock_movements WHERE product_id = $1`, [pid['PT-TOM4']])).q;
    await db.query(`INSERT INTO stock_counts (tenant_id, product_id, counted_qty, recorded_qty, status, note, counted_by, counted_at, synthetic) VALUES (app_tenant(), $1, $2, $3, 'pending_review', 'Comptage du rayon épicerie', $4, $5, true)`,
      [pid['PT-TOM4'], Math.max(0, rec - 7), rec, owner.userId, iso(daysAgo(1, 19))]);
    // two older counts that matched
    for (const sku of ['PT-SEM1', 'PT-PAT5']) { const q = (await one(db, `SELECT coalesce(sum(quantity),0)::float q FROM stock_movements WHERE product_id = $1 AND occurred_at < $2`, [pid[sku], iso(daysAgo(20))])).q;
      await db.query(`INSERT INTO stock_counts (tenant_id, product_id, counted_qty, recorded_qty, status, counted_by, reviewed_by, counted_at, reviewed_at, synthetic) VALUES (app_tenant(), $1, $2, $2, 'confirmed', $3, $3, $4, $4, true)`, [pid[sku], q, owner.userId, iso(daysAgo(20, 20))]); }
    // a couple of customer remarks
    await db.query(`INSERT INTO customer_feedback (tenant_id, customer_id, product_id, kind, body, occurred_at, synthetic) VALUES (app_tenant(), $1, $2, 'complaint', 'Yaourts proches de la date', $3, true), (app_tenant(), $4, NULL, 'praise', 'Toujours bien accueillie', $5, true)`,
      [customers[0], pid['LT-YAO4'], iso(daysAgo(12)), customers[2], iso(daysAgo(30))]);
    // operational tasks
    const due = (n: number, h = 18) => iso(new Date(today().getTime() + n * DAY + h * 3600000));
    await createTask(db, { title: 'Compter le rayon boissons', expectedOutcome: 'Comptage saisi dans Produits & stock', assigneeEmployeeId: staff['Yacine M.'], dueAt: due(2), priority: 'medium' }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Vérifier les dates des produits laitiers', expectedOutcome: 'Produits proches de la date mis en avant', assigneeEmployeeId: staff['Karima H.'], dueAt: due(1), priority: 'high' }, { userId: owner.userId, aiJobId: null });
    await createTask(db, { title: 'Demander un devis huile chez Saidi', expectedOutcome: 'Prix comparé avec Benali', assigneeEmployeeId: staff['Nadir T.'], dueAt: due(3), priority: 'medium' }, { userId: owner.userId, aiJobId: null });
    return { sales, purchases };
  });
  return { owner, stats };
}

export async function shopVolumes(db: Db) {
  return (await many(db, `SELECT (SELECT count(*) FROM products)::int AS products, (SELECT count(*) FROM transactions WHERE deleted_at IS NULL)::int AS sales, (SELECT count(*) FROM purchases)::int AS purchases,
    (SELECT count(*) FROM expenses)::int AS expenses, (SELECT count(*) FROM suppliers)::int AS suppliers, (SELECT count(*) FROM customers)::int AS customers, (SELECT count(*) FROM stock_movements)::int AS stock_movements`))[0];
}
