/**
 * Mock personas for frontend-only work. Three companies, one per workspace profile, with synthetic data
 * shaped exactly like the API responses so every screen can be built and reviewed without the server.
 */
export type ProfileId = 'shop' | 'ecommerce' | 'sme';

let s = 7;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const DAY = 86400000;
export const iso = (daysAgo: number, h = 12) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10) + `T${String(h).padStart(2, '0')}:00:00.000Z`;
export const ymd = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
let n = 0;
const id = (p: string) => `${p}-${(++n).toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`.slice(0, 36);

const RISK_CATS: Record<ProfileId, { key: string; name: string }[]> = {
  shop: [['cash_flow', 'Financial & cash flow'], ['inventory', 'Inventory & stock'], ['sales_demand', 'Sales & demand'], ['supplier', 'Supplier'], ['loss_discrepancy', 'Loss & stock discrepancy'], ['product_quality', 'Product quality & expiry'], ['customer_reputation', 'Customer & reputation'], ['operational', 'Operational continuity']].map(([key, name]) => ({ key, name })),
  ecommerce: [['profitability', 'Financial & profitability'], ['orders', 'Order management'], ['inventory', 'Inventory & stock'], ['delivery', 'Delivery & logistics'], ['cod_payment', 'Cash on delivery & payments'], ['marketing', 'Marketing & advertising'], ['customer_reputation', 'Customer & reputation'], ['supplier', 'Supplier & procurement'], ['fraud_review', 'Transaction anomalies (review)'], ['cybersecurity', 'Digital & cybersecurity'], ['integration', 'Platforms & integrations'], ['legal_privacy', 'Legal, regulatory & privacy']].map(([key, name]) => ({ key, name })),
  sme: [['financial', 'Financial'], ['operational', 'Operational'], ['commercial', 'Commercial & market'], ['supplier', 'Supplier & procurement'], ['strategic', 'Strategic'], ['hr', 'Human resources'], ['legal', 'Legal & regulatory'], ['cybersecurity', 'Digital & cybersecurity']].map(([key, name]) => ({ key, name })),
};

/** Sidebar order: daily work first, analysis next, team, then settings (pinned to the bottom of the sidebar). */
const NAV: Record<ProfileId, { group: string; items: string[] }[]> = {
  shop: [
    { group: 'My shop', items: ['overview', 'sales', 'stock', 'customers', 'suppliers', 'expenses'] },
    { group: 'Insights', items: ['risk', 'opportunities', 'strategies', 'market', 'performance', 'assistant'] },
    { group: 'Settings', items: ['data', 'integrations', 'profile', 'admin'] },
  ],
  ecommerce: [
    { group: 'Operations', items: ['overview', 'orders', 'delivery', 'stock', 'customers', 'suppliers'] },
    { group: 'Money & marketing', items: ['profitability', 'marketing'] },
    { group: 'Insights', items: ['risk', 'opportunities', 'strategies', 'market', 'performance', 'assistant'] },
    { group: 'Team', items: ['approvals', 'tasks'] },
    { group: 'Settings', items: ['data', 'integrations', 'profile', 'admin'] },
  ],
  sme: [
    { group: 'Company', items: ['overview', 'intelligence'] },
    { group: 'Departments', items: ['crm', 'projects', 'invoicing', 'services', 'suppliers', 'hr'] },
    { group: 'Insights', items: ['risk', 'opportunities', 'strategies', 'market', 'performance', 'assistant'] },
    { group: 'Team', items: ['approvals', 'tasks'] },
    { group: 'Settings', items: ['profile', 'data', 'integrations', 'admin'] },
  ],
};

const MODULES: Record<ProfileId, string[]> = {
  shop: ['sales', 'stock', 'suppliers', 'expenses'],
  ecommerce: ['orders', 'delivery', 'marketing', 'stock', 'suppliers', 'expenses'],
  sme: ['crm', 'projects', 'invoicing', 'suppliers', 'expenses'],
};
const SHARED = ['overview', 'profile', 'data', 'intake', 'finance', 'customers', 'products', 'market', 'risk', 'opportunities', 'strategies', 'execution', 'performance', 'integrations', 'team', 'tasks', 'notifications', 'admin', 'ai'];
const ALL = [...SHARED, 'sales', 'stock', 'suppliers', 'expenses', 'orders', 'delivery', 'marketing', 'crm', 'projects', 'invoicing'];

export const COMPANIES: Record<ProfileId, { tenant: string; name: string; owner: string; email: string; edition: string; editionName: string; examples: string[] }> = {
  shop: { tenant: 'mock-shop', name: 'Supérette El Amel', owner: 'Samir Boudiaf', email: 'shop.owner@ignite3.test', edition: 'shop', editionName: 'Physical Shop',
    examples: ['Which products should I reorder this week?', 'Which products sell best?', 'Which products have weak margins?', 'Why did sales go down?', 'What should I improve this week?'] },
  ecommerce: { tenant: 'mock-ecommerce', name: 'Nova Store', owner: 'Lina Kaci', email: 'ecom.owner@ignite3.test', edition: 'ecommerce', editionName: 'E-commerce',
    examples: ['Which campaigns bring delivered, profitable orders?', 'Why is ad spend rising without more profit?', 'Which delivery company fails most, and where?', 'Which COD amounts are still not collected?', 'What should our marketing priorities be next week?'] },
  sme: { tenant: 'mock-sme', name: 'Atlas Services Techniques', owner: 'Karim Aït Ali', email: 'sme.owner@ignite3.test', edition: 'sme', editionName: 'General SME',
    examples: ['Will cash cover the next 60 days?', 'Which projects are losing margin?', 'Which clients are up for renewal?', 'Which services earn the most?', 'Where does the business depend on one person or supplier?'] },
};

export function context(p: ProfileId) {
  const c = COMPANIES[p];
  const on = new Set([...SHARED, ...MODULES[p]]);
  return {
    permissions: ['*'], role: 'owner', employeeId: 'emp-owner', currency: 'DZD',
    modules: Object.fromEntries(ALL.map((m) => [m, on.has(m)])),
    edition: { id: c.edition, name: c.editionName, profile: p }, terminology: {},
    workspace: { profile: p, nav: NAV[p], home: '/', kpis: [], riskCategories: RISK_CATS[p], specialists: [], assistantExamples: c.examples, onboardingChecklist: [],
      intakeGuidance: p === 'shop' ? { spreadsheets: 'Sales, stock, product lists, expenses', pdf: 'Receipts, invoices, supplier documents', images: 'Photos of receipts, invoices and stock counts', manual: 'primary' }
        : p === 'ecommerce' ? { spreadsheets: 'Orders, products, ad reports, delivery and finance exports', pdf: 'Supplier invoices, settlement and delivery reports', images: 'Product or delivery evidence, invoices', manual: 'secondary' }
        : { spreadsheets: 'Finance, CRM, project and HR/admin records', pdf: 'Contracts, invoices, project and company documents', images: 'Signed documents and scanned records', manual: 'supported' } },
  };
}

// ───────────────────────── shared builders ─────────────────────────
type Risk = { title: string; category: string; severity: string; likelihood: number | null; impact: number | null; action: string; desc: string; exposure?: number; trend?: string; status?: string; module?: string };
function risks(list: Risk[]) {
  return list.map((r) => ({ id: id('risk'), key: r.title, detector: 'mock', category: r.category, title: r.title, description: r.desc, module_id: r.module ?? null, likelihood: r.likelihood, impact: r.impact,
    score: r.likelihood && r.impact ? r.likelihood * r.impact : null, severity: r.severity, confidence: r.likelihood ? 'medium' : 'preliminary', evidence_class: r.likelihood ? 'calculated' : 'hypothesis',
    potential_impact: r.desc, exposure: r.exposure ?? null, exposure_amount: r.exposure ?? null, recommended_action: r.action, limitations: ['Synthetic demo data.'], period_start: ymd(30), period_end: ymd(0),
    status: r.status ?? 'new', trend: r.trend ?? 'new', owner: null, owner_user_id: null, task_id: null, detected_at: iso(int(1, 12)), last_evaluated_at: iso(0, 8), data: {} }));
}
function customers(names: string[], kind: 'person' | 'business', regions: string[]) {
  return names.map((name, i) => {
    const purchases = kind === 'business' ? int(2, 14) : int(0, 9);
    const avg = kind === 'business' ? int(150, 900) * 1000 : int(400, 4500);
    return { id: id('cust'), name, phone: `0${pick(['5', '6', '7'])}${String(10000000 + i * 7919).slice(0, 8)}`, email: kind === 'business' ? `contact${i}@client.example` : null, city: pick(regions), region: pick(regions), kind,
      purchases, total_spent: purchases * avg, avg_purchase: purchases ? avg : null, last_purchase: purchases ? iso(int(1, 120)) : null, complaints: rnd() < 0.1 ? int(1, 3) : 0,
      segment: purchases >= 4 ? 'loyal' : purchases >= 2 ? 'returning' : purchases === 1 ? 'one_time' : 'no_purchases', created_at: iso(int(30, 300)), synthetic: true };
  });
}
function suppliers(list: [string, string, number, number, number, number, number][]) {
  return list.map(([name, category, spend, share, late, withDate, owed]) => ({ id: id('sup'), name, category, contact_name: pick(['Hamid', 'Nassima', 'Rachid', 'Karim', 'Meriem']), phone: '0550 11 22 33', email: null,
    payment_terms_days: 30, lead_time_days: int(2, 15), purchases: int(5, 30), spend, spend_share_pct: share, deliveries_with_date: withDate, late_deliveries: late, avg_delay_days: late ? 2.4 : 0, outstanding: owed, next_due: owed ? ymd(-int(3, 20)) : null, products: int(2, 8) }));
}
function stockItems(list: [string, string, number, number, number, number, number, string, string[]][]) {
  return list.map(([name, category, cost, price, qty, min, perDay, supplier, flags]) => ({ id: id('prod'), sku: name.slice(0, 3).toUpperCase() + int(10, 99), name, category, variant: null, image_url: null, status: 'active',
    price, cost, min_stock: min, tracks_expiry: false, supplier_id: null, supplier, qty, last_movement_at: iso(int(0, 5)), last_sale_at: flags.includes('slow_moving') ? iso(70) : iso(0), sold_30: Math.round(perDay * 30), sold_90: Math.round(perDay * 90),
    sold_prev_30: Math.round(perDay * 30 * (0.8 + rnd() * 0.4)), tracked: true, perDay, daysCover: perDay ? Math.round((qty / perDay) * 10) / 10 : null, marginPct: Math.round(((price - cost) / price) * 1000) / 10,
    stockValue: qty * cost, idleDays: flags.includes('slow_moving') ? 70 : 0, flags, reorderQty: flags.includes('low_stock') ? Math.ceil(perDay * 14 + min - qty) : null, demandChangePct: int(-15, 20) }));
}
function trendDays(days: number, base: number, noise = 0.25) {
  return Array.from({ length: days }, (_, i) => ({ day: ymd(days - 1 - i), total: Math.round(base * (1 - noise / 2 + rnd() * noise) * ([5].includes(new Date(Date.now() - (days - 1 - i) * DAY).getUTCDay()) ? 0.55 : 1)) }));
}

// ───────────────────────── Physical Shop ─────────────────────────
function shop() {
  const items = stockItems([
    ['Lait UHT 1 L', 'Produits laitiers', 104, 125, 74, 120, 41.5, 'Laiterie Distribution Centre', ['low_stock']],
    ['Eau minérale 1,5 L', 'Boissons', 30, 45, 410, 150, 31.6, 'Sarl El Baraka Distribution', []],
    ['Boisson gazeuse 1 L', 'Boissons', 88, 130, 186, 60, 14.2, 'Sarl El Baraka Distribution', []],
    ['Jus d’orange 1 L', 'Boissons', 110, 150, 64, 10, 5.1, 'Sarl El Baraka Distribution', []],
    ['Café moulu 250 g', 'Épicerie', 290, 380, 41, 8, 3.4, 'Alimentation Générale Saidi', []],
    ['Yaourt nature x4', 'Produits laitiers', 118, 160, 36, 12, 6.2, 'Laiterie Distribution Centre', []],
    ['Fromage portions x8', 'Produits laitiers', 215, 290, 30, 8, 3.1, 'Laiterie Distribution Centre', []],
    ['Beurre 250 g', 'Produits laitiers', 310, 380, 22, 6, 2.6, 'Laiterie Distribution Centre', []],
    ['Semoule fine 1 kg', 'Épicerie', 112, 140, 88, 20, 7.9, 'Alimentation Générale Saidi', []],
    ['Huile de table 1 L', 'Épicerie', 290, 330, 75, 15, 5.9, 'Grossiste Benali', ['weak_margin']],
    ['Sucre 1 kg', 'Épicerie', 98, 125, 70, 15, 5.4, 'Alimentation Générale Saidi', []],
    ['Pâtes 500 g', 'Épicerie', 58, 85, 96, 20, 6.8, 'Alimentation Générale Saidi', []],
    ['Lentilles 1 kg', 'Épicerie', 205, 270, 33, 6, 2.0, 'Grossiste Benali', []],
    ['Concentré de tomate 400 g', 'Épicerie', 68, 100, 67, 15, 5.2, 'Grossiste Benali', []],
    ['Chips 100 g', 'Snacks', 58, 90, 77, 20, 7.5, 'Sarl El Baraka Distribution', []],
    ['Biscuits chocolat', 'Snacks', 48, 75, 91, 20, 8.6, 'Sarl El Baraka Distribution', []],
    ['Lessive poudre 4 kg', 'Entretien', 950, 1250, 24, 3, 0, 'Alimentation Générale Saidi', ['slow_moving']],
    ['Désodorisant intérieur', 'Entretien', 280, 390, 18, 3, 0.4, 'Alimentation Générale Saidi', []],
  ]);
  const byName = (n: string) => items.find((i) => i.name === n)!;
  const sups = suppliers([['Sarl El Baraka Distribution', 'Grossiste alimentaire', 812000, 38, 0, 24, 0], ['Laiterie Distribution Centre', 'Produits laitiers', 506000, 24, 3, 33, 26460],
    ['Grossiste Benali', 'Huiles & épicerie', 318000, 15, 1, 12, 26094], ['Alimentation Générale Saidi', 'Grossiste alimentaire', 482000, 23, 0, 18, 0]]);
  const days = trendDays(90, 42000, 0.18).map((d, i) => ({ ...d, total: Math.round(d.total * (0.94 + i * 0.0012)) }));
  const salesDays = days.slice().reverse().map((d) => { const n2 = int(88, 120); const cash = Math.round(d.total * 0.86); return { day: d.day, sales: n2, total: d.total, daily_totals: 0, itemised: n2, cash, other: d.total - cash, discounts: int(0, 60) }; });
  const sales = Array.from({ length: 60 }, (_, i) => { const a = pick(items.slice(0, 16)), b = pick(items.slice(0, 16)); const q = int(1, 3);
    return { id: id('sale'), occurred_at: iso(Math.floor(i / 25), 8 + (i % 12)), total: a.price * q + b.price, payment_method: rnd() < 0.86 ? 'cash' : 'card', discount: 0, entry_mode: 'manual', synthetic: true, customer: rnd() < 0.1 ? 'Nadia Bouzid' : null, recorded_by: 'Samir Boudiaf',
      lines: [{ product: a.name, productId: a.id, quantity: q, unitPrice: a.price, total: a.price * q }, { product: b.name, productId: b.id, quantity: 1, unitPrice: b.price, total: b.price }] }; });
  const custs = customers(['Nadia Bouzid', 'Rachid Ferhat', 'Famille Larbi', 'Houria Kaci', 'Mohamed Hadj', 'Fatiha Zerrouki', 'Mustapha Belkacem', 'Leila Amrani', 'Ali Djebbar', 'Samira Ouali', 'Kamel Sahraoui', 'Zohra Mebarki'], 'person', ['Alger']);
  const purchases = Array.from({ length: 24 }, (_, i) => { const sp = sups[i % 4]; const it = items.filter((x) => x.supplier === sp.name).slice(0, 2); const total = it.reduce((a, x) => a + x.cost * 40, 0);
    return { id: id('pur'), supplier_id: sp.id, supplier: sp.name, reference: `BC-${ymd(i * 3).replace(/-/g, '')}`, status: i < 2 ? 'ordered' : 'received', ordered_at: iso(i * 3, 19), expected_at: ymd(i * 3 - 2), received_at: i < 2 ? null : iso(i * 3 - 2),
      total, paid_amount: i < 4 ? 0 : total, due_date: ymd(i * 3 - 30), lines: it.map((x) => ({ id: id('pl'), productId: x.id, product: x.name, quantity: 40, unitCost: x.cost, received: i < 2 ? 0 : 40, expiresOn: null })) }; });
  const expenses: any[] = [['rent', 'Loyer du local', 60000, 17], ['utilities', 'Électricité (Sonelgaz)', 14200, 8], ['utilities', 'Eau', 2400, 8], ['wages', 'Salaires (2 employés)', 80000, 21], ['supplies', 'Sacs et emballages', 1650, 4], ['transport', 'Transport marchandises', 2300, 4],
    ['rent', 'Loyer du local', 60000, 47], ['utilities', 'Électricité (Sonelgaz)', 13600, 38], ['wages', 'Salaires (2 employés)', 80000, 51], ['supplies', 'Sacs et emballages', 1400, 11]]
    .map(([category, description, amount, ago]) => ({ id: id('exp'), occurred_at: iso(ago as number, 10), category, description, amount, due_date: null, paid_at: iso(ago as number, 10), payment_method: 'cash', recurring: ['rent', 'wages', 'utilities'].includes(category as string) ? 'monthly' : null, synthetic: true, supplier: null, source: 'manual' }));
  expenses.unshift({ id: id('exp'), occurred_at: iso(-14), category: 'rent', description: 'Loyer du local', amount: 60000, due_date: ymd(-14), paid_at: null as any, payment_method: null as any, recurring: 'monthly', synthetic: true, supplier: null as string | null, source: 'manual' });
  const rk = risks([
    { title: 'Lait UHT 1 L may run out in 2 days', category: 'inventory', severity: 'high', likelihood: 4, impact: 3, action: 'Order about 520 units from Laiterie Distribution Centre today.', desc: '74 left; about 41 sold per day over the last 30 days (minimum set at 120).', exposure: 9250, module: 'stock' },
    { title: 'Grossiste Benali raised the cost of Huile de table 1 L by 8%', category: 'supplier', severity: 'moderate', likelihood: 3, impact: 3, action: 'Compare with Alimentation Générale Saidi or raise the shelf price by 10 DZD.', desc: 'Purchase cost went from 268 DZD to 290 DZD. Margin at the current selling price falls from 18.8% to 12.1%.', module: 'suppliers' },
    { title: 'Lessive poudre 4 kg has not sold for 64 days', category: 'inventory', severity: 'moderate', likelihood: 3, impact: 2, action: 'Place it near the till or bundle it with a best-seller; pause reordering.', desc: '24 units (22,800 DZD at cost) are sitting in stock.', exposure: 22800, module: 'stock' },
    { title: 'Stock count for Concentré de tomate 400 g differs from the records (−3)', category: 'loss_discrepancy', severity: 'low', likelihood: 2, impact: 1, action: 'Recount and check recent sales before confirming.', desc: 'Counted 64, records showed 67. Usually an unrecorded sale or a damaged can.', module: 'stock' },
    { title: 'Yaourt nature x4: a batch expires in 5 days', category: 'product_quality', severity: 'low', likelihood: 3, impact: 1, action: 'Put these units at the front of the fridge.', desc: 'About 12 units from this batch are still on the shelf.', module: 'stock' },
    { title: 'Laiterie Distribution Centre delivered late 3 times out of 33', category: 'supplier', severity: 'low', likelihood: 2, impact: 2, action: 'Keep ordering on Wednesdays for Friday stock.', desc: 'Average delay 1 day after the expected date.', module: 'suppliers' },
  ]);
  const week = days.slice(-7).reduce((a, d) => a + d.total, 0), prevWeek = days.slice(-14, -7).reduce((a, d) => a + d.total, 0);
  const overview = (range: string) => { const len = range === 'today' ? 1 : range === 'week' ? 7 : 30; const cur = days.slice(-len).reduce((a, d) => a + d.total, 0), prev = days.slice(-2 * len, -len).reduce((a, d) => a + d.total, 0);
    return { range: { from: ymd(len - 1), to: ymd(0), days: len }, currency: 'DZD', sales: { total: cur, count: len * 104, previous: prev, changePct: Math.round(((cur - prev) / prev) * 1000) / 10, dailyTotals: 0 },
      grossMargin: { pct: 18.3, coveragePct: 96 }, expenses: { total: len === 1 ? 0 : len === 7 ? 14200 : 214600, n: len === 7 ? 1 : 7 }, purchases: { total: len === 1 ? 46200 : len === 7 ? 241800 : 1032000, n: len === 1 ? 1 : len === 7 ? 8 : 34 },
      bestSellers: ['Lait UHT 1 L', 'Eau minérale 1,5 L', 'Boisson gazeuse 1 L', 'Biscuits chocolat', 'Semoule fine 1 kg'].map((nm, i) => ({ id: byName(nm).id, name: nm, units: Math.round(byName(nm).perDay * len * 1), revenue: 0 })),
      lowStock: items.filter((i) => i.flags.includes('low_stock')), slowMoving: items.filter((i) => i.flags.includes('slow_moving')), attention: rk.slice(0, 5), trend: days.slice(-30),
      explain: [`Recorded sales are ${cur >= prev ? 'up' : 'down'} ${Math.abs(Math.round(((cur - prev) / prev) * 1000) / 10)}% compared with the previous ${len === 1 ? 'day' : `${len} days`}. The records do not say why.`], access: { sales: true, money: true, stock: true } }; };
  void week; void prevWeek;
  return {
    '/shop/overview': (q: URLSearchParams) => overview(q.get('range') ?? 'week'),
    '/sales/days': () => salesDays, '/sales': () => sales,
    '/stock/products': () => ({ items, categories: [...new Set(items.map((i) => i.category))], expiring: [{ id: id('mv'), product_id: byName('Yaourt nature x4').id, name: 'Yaourt nature x4', expires_on: ymd(-5), received: 36, days_left: 5, possibly_left: 12, cost: 118 }],
      pendingCounts: [{ id: id('cnt'), product_id: byName('Concentré de tomate 400 g').id, name: 'Concentré de tomate 400 g', counted_qty: 64, recorded_qty: 67, difference: -3, counted_at: iso(1, 19), status: 'pending_review' }],
      totals: { products: items.length, stockValue: items.reduce((a, i) => a + i.stockValue, 0), low: 1, slow: 1, weakMargin: 1, withoutCost: 0 } }),
    '/stock/price-changes': () => [{ product_id: byName('Huile de table 1 L').id, supplier_id: sups[2].id, product: 'Huile de table 1 L', supplier: 'Grossiste Benali', prev_cost: 268, cost: 290, change_pct: 8, marginBefore: 18.8, marginAfter: 12.1, changed_at: ymd(17), ordered_at: ymd(3) }],
    items, sups, custs, purchases, expenses, rk,
    '/money/summary': () => ({ period: { from: ymd(29), to: ymd(0) }, currency: 'DZD', revenue: { recorded: 1268400, count: 3120, itemised: 1268400 }, grossMargin: { profit: 232100, pct: 18.3, coveragePct: 96 },
      expenses: { total: 214600, n: 7, byCategory: [{ category: 'wages', total: 120000 }, { category: 'rent', total: 60000 }, { category: 'utilities', total: 16600 }, { category: 'transport', total: 11800 }, { category: 'supplies', total: 6200 }] },
      purchases: { total: 1032000, paid: 988400 }, cash: { cash_in: 1196000, cash_out: 1151000 }, position: { amount: 286500, basis: 'last recorded balance plus money movements since', confidence: 'medium', lastTillCount: { amount: 41250, occurred_at: iso(1, 21) } },
      upcoming: { total: 130060, overdue: 0, items: [{ type: 'purchase', id: 'x1', label: 'Laiterie Distribution Centre · BC-20261216', amount: 26460, due: ymd(-9) }, { type: 'purchase', id: 'x2', label: 'Grossiste Benali · BC-20261211', amount: 43600, due: ymd(-11) }, { type: 'expense', id: 'x3', label: 'Loyer du local', amount: 60000, due: ymd(-14) }] },
      notes: ['Gross margin uses only sales lines with a known purchase cost.', 'This is not a full accounting statement; net profit is not calculated because taxes, depreciation and owner drawings are not recorded.'] }),
    '/cash': () => ({ position: { amount: 286500, basis: 'last recorded balance plus money movements since', confidence: 'medium', lastTillCount: { amount: 41250, occurred_at: iso(1, 21) } },
      entries: Array.from({ length: 30 }, (_, i) => ({ id: id('ce'), occurred_at: iso(Math.floor(i / 3), 9 + (i % 10)), kind: i % 5 === 4 ? 'out' : 'in', amount: i % 5 === 4 ? int(1000, 26000) : int(150, 900), method: 'cash', note: i % 5 === 4 ? 'Paiement fournisseur' : 'Sale', by_name: 'Samir Boudiaf' })) }),
  };
}

// ───────────────────────── E-commerce ─────────────────────────
function ecom() {
  const items = stockItems([
    ['Écouteurs sans fil Pulse', 'Audio', 1500, 3900, 96, 10, 4.1, 'AliSource Import', []], ['Organisateur maquillage rotatif', 'Beauté', 700, 1900, 120, 10, 3.6, 'Grossiste El Hamiz', []],
    ['Montre connectée Fit', 'Tech', 2800, 5900, 44, 10, 1.4, 'AliSource Import', []], ['Lampe LED de bureau', 'Maison', 1200, 2900, 52, 10, 1.3, 'Grossiste El Hamiz', []],
    ['Mini blender portable', 'Cuisine', 1950, 3900, 6, 15, 1.2, 'Shenzhen Direct Trading', ['low_stock']], ['Diffuseur d’arômes', 'Maison', 1300, 3200, 46, 15, 1.1, 'Shenzhen Direct Trading', []],
    ['Brosse lissante chauffante', 'Beauté', 2100, 4500, 37, 10, 1.5, 'Shenzhen Direct Trading', []], ['Tapis de yoga 6 mm', 'Sport', 1650, 2500, 41, 10, 1.0, 'Oran Wholesale', ['weak_margin']],
    ['Coque magnétique téléphone', 'Accessoires', 380, 990, 88, 10, 1.9, 'Grossiste El Hamiz', []], ['Sac banane urbain', 'Accessoires', 900, 2200, 39, 10, 0.9, 'Oran Wholesale', []],
    ['Kit ongles gel UV', 'Beauté', 2600, 3900, 22, 10, 0, 'AliSource Import', ['slow_moving']],
  ]);
  const regions = ['Alger', 'Oran', 'Constantine', 'Blida', 'Sétif', 'Annaba', 'Tizi Ouzou', 'Béjaïa'];
  const custs = customers(['Amine Belkacem', 'Sara Khelifi', 'Yasmine Mebarki', 'Mehdi Hamel', 'Nour Saadi', 'Rania Taleb', 'Walid Zitouni', 'Imane Amrouche', 'Bilal Derradji', 'Lydia Lahlou', 'Sofiane Rahmani', 'Ines Brahimi', 'Karim Kherbache', 'Meriem Mokrani', 'Yanis Hamidi', 'Amel Saidani', 'Hichem Tebboune', 'Dounia Zerrouki', 'Anis Allouache', 'Feriel Daoudi'], 'person', regions);
  const camps = [
    { name: 'Écouteurs — audience large', platform: 'meta', objective: 'sales', spend: 186000, clicks: 9800, impressions: 610000, reported_conversions: 205, reported_revenue: 799000, orders: 182, confirmed: 158, delivered: 131, lost: 51, delivered_revenue: 534000, collected: 468000, refunds: 7800, cogs: 196500, shipping: 59000 },
    { name: 'Retargeting visiteurs 30 jours', platform: 'meta', objective: 'sales', spend: 96000, clicks: 2360, impressions: 131000, reported_conversions: 152, reported_revenue: 516000, orders: 138, confirmed: 131, delivered: 121, lost: 12, delivered_revenue: 512000, collected: 451000, refunds: 0, cogs: 182000, shipping: 55000 },
    { name: 'Brosse lissante — lancement', platform: 'meta', objective: 'launch', spend: 88000, clicks: 3900, impressions: 214000, reported_conversions: 92, reported_revenue: 410000, orders: 79, confirmed: 72, delivered: 64, lost: 15, delivered_revenue: 288000, collected: 251000, refunds: 9000, cogs: 134400, shipping: 28800 },
    { name: 'TikTok — Organisateur Spark Ads', platform: 'tiktok', objective: 'sales', spend: 72000, clicks: 7640, impressions: 695000, reported_conversions: 150, reported_revenue: 300000, orders: 125, confirmed: 113, delivered: 104, lost: 15, delivered_revenue: 238000, collected: 211000, refunds: 0, cogs: 79000, shipping: 49000 },
    { name: 'TikTok — Gadgets vidéos UGC', platform: 'tiktok', objective: 'traffic', spend: 81000, clicks: 4860, impressions: 442000, reported_conversions: 57, reported_revenue: 160000, orders: 57, confirmed: 50, delivered: 45, lost: 9, delivered_revenue: 132000, collected: 118000, refunds: 0, cogs: 63000, shipping: 22000 },
  ].map((c) => { const contribution = c.delivered_revenue - c.cogs - c.shipping - c.refunds - c.spend; return { id: id('camp'), status: 'active', synthetic: false, daily_budget: Math.round(c.spend / 90), video_views: null, ...c,
    ctrPct: Math.round((c.clicks / c.impressions) * 1000) / 10, cpc: Math.round(c.spend / c.clicks), cpm: Math.round((c.spend / c.impressions) * 1000), platformRoas: Math.round((c.reported_revenue / c.spend) * 100) / 100,
    deliveredRoas: Math.round((c.delivered_revenue / c.spend) * 100) / 100, costPerOrder: Math.round(c.spend / c.orders), costPerDelivered: Math.round(c.spend / c.delivered), orderConversionPct: Math.round((c.orders / c.clicks) * 1000) / 10,
    deliveryRatePct: Math.round((c.delivered / c.orders) * 1000) / 10, contribution, contributionPerOrder: Math.round(contribution / c.delivered) }; });
  const statuses = ['delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'cancelled', 'returned', 'delivered'];
  const providers = [{ id: id('dp'), name: 'Rapido Colis', contact: 'support@rapido.example', cod_supported: true, settlement_days: 7, active: true, connection_id: 'c1' }, { id: id('dp'), name: 'EcoLivraison', contact: 'pro@ecolivraison.example', cod_supported: true, settlement_days: 10, active: true, connection_id: null }];
  const orders = Array.from({ length: 160 }, (_, i) => { const it = pick(items.slice(0, 10)); const c = pick(custs); const st = i < 6 ? (['new', 'new', 'confirmed', 'preparing', 'shipped', 'new'] as const)[i] : i < 14 ? pick(['shipped', 'shipped', 'preparing', 'delivered']) : pick(statuses); const camp = rnd() < 0.7 ? pick(camps) : null; const prov = ['Constantine', 'Sétif', 'Annaba'].includes(c.region) ? providers[1] : providers[0];
    const cod = rnd() < 0.87; const total = it.price + 400;
    return { id: id('ord'), external_ref: `NV-${1763 - i}`, channel: 'sandbox_store', status: st, ordered_at: iso(Math.floor(i / 2), 9 + (i % 12)), payment_method: cod ? 'cod' : 'card', payment_status: !cod ? 'paid' : st === 'delivered' ? (i < 24 ? pick(['pending_collection', 'collected']) : 'paid') : st === 'returned' ? 'refunded' : 'unpaid',
      total, region: c.region, city: c.region, synthetic: true, confirmation_attempts: st === 'new' ? int(0, 2) : 0, customer: c.name, customer_id: c.id, phone: c.phone, campaign: camp?.name ?? null, campaign_platform: camp?.platform ?? null,
      provider: ['shipped', 'delivered', 'returned'].includes(st) ? prov.name : null, provider_id: prov.id, shipment_status: st === 'shipped' ? 'in_transit' : st === 'delivered' ? 'delivered' : st === 'returned' ? 'failed' : null, tracking_number: ['shipped', 'delivered', 'returned'].includes(st) ? `RPD${100000 + i}` : null, items: 1,
      _product: it }; });
  const rk = risks([
    { title: 'Mini blender portable runs out in 5 days; next import in 20 days', category: 'inventory', severity: 'high', likelihood: 4, impact: 3, action: 'Order 30 units from a local wholesaler as a bridge, or pause the ads on this product.', desc: '6 left; about 1.2 sold per day. The Shenzhen order arrives in about 20 days.', exposure: 39000, module: 'stock' },
    { title: 'TikTok — Gadgets vidéos UGC loses 34,000 DZD after delivery costs', category: 'marketing', severity: 'moderate', likelihood: 3, impact: 3, action: 'Pause the campaign or move its budget to Meta retargeting.', desc: '45 delivered orders for 81,000 DZD of spend over 90 days.', exposure: 34000, module: 'marketing' },
    { title: 'EcoLivraison fails 31% of deliveries in Constantine', category: 'delivery', severity: 'moderate', likelihood: 3, impact: 3, action: 'Confirm Constantine orders by phone before shipping, or test Rapido Colis there.', desc: '13 failed or returned out of 42 shipments, against 7% for Rapido Colis.', module: 'delivery' },
    { title: '3 COD settlements are past the courier’s delay (12,900 DZD)', category: 'cod_payment', severity: 'low', likelihood: 3, impact: 1, action: 'Ask Rapido Colis for the settlement statement of last week.', desc: '3 delivered orders not yet settled after 7 days.', exposure: 12900, module: 'delivery' },
    { title: '3 returns for Brosse lissante chauffante in 45 days', category: 'customer_reputation', severity: 'low', likelihood: 2, impact: 2, action: 'Check the batch and the product description.', desc: 'Return rate 6.2% against 3% for the store.', module: 'customers' },
    { title: 'Tapis de yoga 6 mm keeps 5% after product and delivery costs', category: 'profitability', severity: 'low', likelihood: 3, impact: 1, action: 'Raise the price to 2,700 DZD or sell it in a bundle.', desc: '26 units delivered in 30 days.', module: 'stock' },
  ]);
  const placed = 936, deliveredV = 3276000;
  const funnel = { placed: 312, placed_value: 1436000, confirmed: 274, awaiting_confirmation: 4, unconfirmed_over_48h: 0, shipped: 262, delivered: 238, delivered_value: 1092000, cancelled: 38, cancelled_value: 171000, returned: 22, returned_value: 96000, in_progress: 14, refunds: 8200, collected: 948000, outstanding: 144000, avgOrderValue: 4603, cancellationRatePct: 12.2, deliveryRatePct: 91.5, returnRatePct: 8.5, closedOrders: 298 };
  void placed; void deliveredV;
  const profit = { period: { from: ymd(29), to: ymd(0) }, funnel,
    waterfall: [{ key: 'placed', label: 'Orders placed', amount: 1436000 }, { key: 'delivered', label: 'Delivered sales', amount: 1092000 }, { key: 'collected', label: 'Cash collected', amount: 948000 }, { key: 'outstanding', label: 'Delivered, not yet collected', amount: 144000 }],
    costs: { productCosts: 412000, shipping: 118000, shippingOnFailed: 9800, refunds: 8200, advertising: 236000, operating: 165000 }, contribution: { amount: 317800, marginPct: 29.1 }, netEstimate: { amount: 152800, label: 'estimate' }, costCoveragePct: 100,
    products: items.map((p) => ({ id: p.id, name: p.name, sku: p.sku, variant: null, category: p.category, price: p.price, cost: p.cost, units_delivered: Math.round(p.perDay * 26), delivered_revenue: Math.round(p.perDay * 26) * p.price, cogs: Math.round(p.perDay * 26) * p.cost,
      shipping_allocated: Math.round(p.perDay * 26) * 450, lines_shipped: Math.round(p.perDay * 30), lines_returned: p.name.startsWith('Brosse') ? 3 : int(0, 2), complaints: p.name.startsWith('Brosse') ? 3 : 0, costKnown: true,
      contribution: Math.round(p.perDay * 26) * (p.price - p.cost - 450), contributionPct: Math.round(((p.price - p.cost - 450) / p.price) * 1000) / 10, returnRatePct: p.name.startsWith('Brosse') ? 6.2 : 3.1 })),
    channels: [{ channel: 'sandbox_store', orders: 291, delivered: 224, delivered_value: 1031000 }, { channel: 'manual', orders: 21, delivered: 14, delivered_value: 61000 }],
    assumptions: ['Delivered sales count orders with status delivered, including the delivery fee charged to the customer.', 'Shipping costs include failed and returned deliveries, which the business still pays for.', 'Advertising is the spend reported by the ad platforms for the period; advertising and delivery expenses are not counted twice.', 'Product cost is known for 100% of delivered product revenue.', 'Net estimate subtracts recorded operating expenses; taxes and depreciation are not recorded, so it is not an accounting profit.'] };
  const byProvider = [{ provider_id: providers[0].id, provider: 'Rapido Colis', region: null, shipments: 324, delivered: 301, failed: 23, in_transit: 12, late: 11, avg_days: 2.6, shipping_cost: 145800, failure_rate_pct: 7.1 },
    { provider_id: providers[1].id, provider: 'EcoLivraison', region: null, shipments: 101, delivered: 81, failed: 20, in_transit: 4, late: 9, avg_days: 3.9, shipping_cost: 45400, failure_rate_pct: 19.8 }];
  const byRegion = regions.flatMap((r) => byProvider.map((p) => { const sh = int(6, 60); const fr = p.provider === 'EcoLivraison' && r === 'Constantine' ? 31 : p.provider === 'EcoLivraison' ? int(9, 16) : int(3, 10); const failed = Math.round((sh * fr) / 100);
    return { ...p, region: r, shipments: sh, failed, delivered: sh - failed, failure_rate_pct: fr, late: int(0, 5), shipping_cost: sh * 455 }; })).filter((r) => !(r.provider === 'EcoLivraison' && !['Constantine', 'Sétif', 'Annaba'].includes(r.region)));
  const outstanding = orders.filter((o) => o.status === 'delivered' && o.payment_method === 'cod' && o.payment_status !== 'paid').map((o, i) => ({ shipment_id: id('shp'), order_id: o.id, external_ref: o.external_ref, tracking_number: o.tracking_number, provider_id: o.provider_id, provider: o.provider,
    region: o.region, delivered_at: o.ordered_at, expected: o.total, collected: o.payment_status === 'collected' ? o.total : null, days_since_delivery: int(1, 20), settlement_days: 7, overdue: i % 2 === 0, customer: o.customer }));
  return {
    items, custs, rk, orders, providers, camps,
    sups: suppliers([['AliSource Import', 'Import Asie', 1650000, 41, 2, 9, 0], ['Grossiste El Hamiz', 'Grossiste local', 920000, 23, 0, 14, 64000], ['Shenzhen Direct Trading', 'Import Asie', 1040000, 26, 3, 6, 0], ['Oran Wholesale', 'Grossiste local', 400000, 10, 0, 7, 38000]]),
    '/commerce/overview': () => ({ period: { from: ymd(29), to: ymd(0) }, currency: 'DZD', funnel, previousFunnel: { ...funnel, placed: 289, delivered_value: 1010000, cancelled: 41, returned: 25 },
      money: { waterfall: profit.waterfall, contribution: profit.contribution, costs: profit.costs, costCoveragePct: 100 }, delivery: { overall: { failure_rate_pct: 10.1, shipments: 425 }, byProvider },
      cod: { delivered_cod: 412, expected: 1810000, collected_by_courier: 1772000, settled_and_received: 1666000, not_settled: 144000, overdue_shipments: 3, overdue_amount: 12900 },
      ads: { spend: 236000, clicks: 11400 }, alerts: rk.slice(0, 6), daily: Array.from({ length: 30 }, (_, i) => ({ day: ymd(29 - i), orders: int(8, 14), delivered: int(6, 11), value: int(32, 60) * 1000 })),
      sources: [{ source: 'meta', orders: 168, share_pct: 53.8 }, { source: 'tiktok', orders: 74, share_pct: 23.7 }, { source: 'none', orders: 70, share_pct: 22.5 }], access: { orders: true, money: true, delivery: true, marketing: true } }),
    '/commerce/profitability': () => profit,
    '/commerce/campaigns': () => camps,
    '/delivery/performance': () => ({ byProvider, byRegion, overall: { failure_rate_pct: 10.1, shipments: 425 } }),
    '/delivery/providers': () => providers,
    '/delivery/shipments': () => orders.filter((o) => o.provider).map((o) => ({ id: id('shp'), order_id: o.id, external_ref: o.external_ref, customer: o.customer, provider: o.provider, tracking_number: o.tracking_number, region: o.region,
      status: o.shipment_status, shipped_at: o.ordered_at, shipping_cost: 450, cod_expected: o.payment_method === 'cod' ? o.total : 0, late: rnd() < 0.08 })),
    '/cod/reconciliation': () => ({ summary: { delivered_cod: 412, expected: 1810000, collected_by_courier: 1772000, settled_and_received: 1666000, not_settled: 144000, overdue_shipments: 3, overdue_amount: 12900 }, outstanding,
      shortCollected: [{ shipment_id: 's1', external_ref: 'NV-1402', provider: 'Rapido Colis', expected: 4300, collected: 3600, gap: 700 }],
      settlements: Array.from({ length: 8 }, (_, i) => { const rep = int(80, 160) * 1000; return { id: id('stl'), provider: i % 2 ? 'EcoLivraison' : 'Rapido Colis', reference: `${i % 2 ? 'ECO' : 'RAPIDO'}-${ymd(14 + i * 7).replace(/-/g, '')}`, settled_at: ymd(14 + i * 7), shipments: int(18, 40), shipments_total: rep + 12000, fees: 12000, amount_reported: rep, amount_received: i === 3 ? rep - 700 : rep, status: i === 3 ? 'discrepancy' : 'reconciled' }; }),
      discrepancies: [{ id: 'd1', reference: 'ECO-20261127', provider: 'EcoLivraison', amount_reported: 96400, amount_received: 95700 }],
      byProvider: [{ id: providers[0].id, name: 'Rapido Colis', settlement_days: 7, unsettled: 24, unsettled_amount: 108000, last_settlement: ymd(4) }, { id: providers[1].id, name: 'EcoLivraison', settlement_days: 10, unsettled: 8, unsettled_amount: 36000, last_settlement: ymd(6) }] }),
    '/marketing/overview': () => ({ period: { from: ymd(89), to: ymd(0) }, totals: { spend: camps.reduce((a, c) => a + c.spend, 0), deliveredRevenue: camps.reduce((a, c) => a + c.delivered_revenue, 0), contributionAfterAds: camps.reduce((a, c) => a + c.contribution, 0), deliveredRoas: Math.round((camps.reduce((a, c) => a + c.delivered_revenue, 0) / camps.reduce((a, c) => a + c.spend, 0)) * 100) / 100 }, campaigns: camps, trend: camps,
      organic: { posts: Array.from({ length: 12 }, (_, i) => { const reel = i % 3 !== 2; const reach = reel ? int(8000, 15000) : int(2800, 5000); const inter = Math.round(reach * (reel ? 0.07 : 0.04)); return { id: id('post'), platform: 'instagram', format: reel ? 'reel' : 'post', caption: `${pick(items).name} — ${reel ? 'démonstration en 15 secondes' : 'photo produit'}`, product: pick(items).name, published_at: iso(85 - i * 7), reach, interactions: inter, engagement_rate_pct: Math.round((inter / reach) * 10000) / 100 }; }),
        byFormat: [{ platform: 'instagram', format: 'reel', posts: 8, avg_reach: 11240, avg_engagement_pct: 6.9 }, { platform: 'instagram', format: 'post', posts: 4, avg_reach: 3810, avg_engagement_pct: 3.6 }] },
      sources: [{ source: 'meta', orders: 472, share_pct: 61 }, { source: 'tiktok', orders: 182, share_pct: 23.5 }, { source: 'none', orders: 120, share_pct: 15.5 }],
      byPlatform: [{ platform: 'meta', spend: 370000, clicks: 16060, impressions: 955000 }, { platform: 'tiktok', spend: 153000, clicks: 12500, impressions: 1137000 }],
      connections: [{ provider_id: 'sandbox_meta_ads', status: 'connected', external_account: 'Nova Store — Meta Ads' }, { provider_id: 'sandbox_tiktok_ads', status: 'connected', external_account: 'Nova Store — TikTok Ads' }],
      definitions: { platformRoas: 'Revenue the ad platform attributes to the ads ÷ spend. Uses the platform’s own attribution; it is not store revenue.', deliveredRoas: 'Delivered order value from orders linked to the campaign ÷ spend.', contribution: 'Delivered order value − product cost − shipping cost − refunds − ad spend, for orders linked to the campaign.' } }),
    '/marketing/plans': () => [{ id: 'plan-1', name: 'Ramadan — packs organisateur + coque', objective: 'sales', stage: 'content', status: 'draft', products: ['Organisateur maquillage rotatif', 'Coque magnétique téléphone'], audience: 'Femmes 20–35 ans, grandes villes', angle: 'Cadeau pratique à petit prix', channels: ['instagram', 'tiktok'], budget: 60000, starts_on: ymd(-10), ends_on: ymd(-40), kpi_targets: { delivered_orders: 120, contribution_per_order: 600 }, content_count: 6, updated_at: iso(0) }],
    '/marketing/content': () => [
      { id: 'ct1', kind: 'hook', title: 'hook — Organisateur maquillage rotatif (version 1)', language: 'fr', status: 'draft', generated_by: 'template', body: { text: 'Vous cherchez Organisateur maquillage rotatif ? Regardez ça.', objective: 'Stop the scroll in the first 2 seconds' }, created_at: iso(0) },
      { id: 'ct2', kind: 'caption', title: 'caption — Organisateur maquillage rotatif', language: 'fr', status: 'approved', generated_by: 'template', body: { text: 'Organisateur maquillage rotatif à 1 900 DZD. Pensé pour femmes 20–35 ans. Livraison partout, paiement à la livraison.\nCommandez maintenant — paiement à la livraison', objective: 'Engagement and messages' }, created_at: iso(0) },
      { id: 'ct3', kind: 'video_script', title: 'video script — Organisateur maquillage rotatif', language: 'fr', status: 'draft', generated_by: 'template', body: { text: '3 raisons de choisir Organisateur maquillage rotatif', steps: ['0–2 s : accroche à l’écran', '2–8 s : gros plan sur le produit en utilisation', '8–12 s : prix 1 900 DZD et livraison', '12–15 s : appel à l’action — commande par message'], cta: 'Écrivez-nous en message pour commander', objective: 'A 15-second video you can film with a phone' }, created_at: iso(0) },
      { id: 'ct4', kind: 'ad_copy', title: 'ad copy — Organisateur maquillage rotatif', language: 'dz', status: 'draft', generated_by: 'template', body: { text: 'راك تحوس على Organisateur maquillage rotatif؟ شوف هادي.\nأطلب دركا — الخلاص عند الاستلام', objective: 'Orders from cold audiences' }, created_at: iso(0) },
    ],
  };
}

// ───────────────────────── General SME ─────────────────────────
function sme() {
  const clientNames = ['Groupe Hôtelier El Djazair', 'Clinique Les Oliviers', 'Usine Textile Sidi Moussa', 'Banque Al Amana (siège)', 'Centre Commercial El Bahia', 'École privée Ibn Sina', 'Hôtel Sahel Oran', 'Résidence Les Pins', 'Laboratoire Pharma Nour', 'Imprimerie Moderne',
    'Agence Immobilière Atlas', 'Cabinet Médical Hydra', 'Restaurant Le Phénicien', 'Lycée International Cheraga', 'Pharmacie Centrale Kouba', 'Bureau d’études Tassili', 'Entrepôt Logistique Rouiba', 'Salle de sport Vital', 'Supérette Chaîne Bon Prix', 'Cimenterie Rais Hamidou'];
  const custs = customers(clientNames, 'business', ['Alger', 'Oran']);
  const services = [['Maintenance préventive CVC (contrat)', 'Maintenance', 180000, 3840000, 1920000, 1920000, 1, 1, 1, 40], ['Installation de climatisation', 'Installation', null, 8800000, 5700000, 3100000, 2, 3, 2, 34.2],
    ['Dépannage électrique', 'Dépannage', 45000, 1260000, 640000, 620000, 2, 2, 0, 42], ['Audit énergétique', 'Conseil', 380000, 1940000, 1450000, 490000, 8, 2, 1, 63], ['Maintenance groupes électrogènes (contrat)', 'Maintenance', 150000, 1260000, 630000, 630000, 1, 1, 1, 36],
    ['Facility management multi-technique', 'Maintenance', 420000, 4120000, 2160000, 1960000, 1, 0, 1, 29]].map(([name, category, price, r6, r90, rp90, l90, lp90, ap, m]) => ({ id: id('svc'), name, category, price, unit_cost: null, revenue_6m: r6, revenue_90d: r90, revenue_prev_90d: rp90, leads_90d: l90, leads_prev_90d: lp90, active_projects: ap, margin_pct: m }));
  const projects = [
    ['Installation CVC — annexe Bab Ezzouar', 0, 'Farid Mansouri', 'active', 'on_track', 9500000, 6250000, 4310000, 60, 34.2, 26.8, null, 'Groupe Hôtelier El Djazair'],
    ['Rénovation électrique atelier 2', 2, 'Amina Cherif', 'active', 'late', 4200000, 2900000, 1318000, 50, 31, 31, 'Tableaux électriques TGBT en attente du fournisseur (commande de 9 semaines)', 'Usine Textile Sidi Moussa'],
    ['Remise à niveau groupes électrogènes — Clinique', 1, 'Mourad Saidi', 'active', 'on_track', 1800000, 1150000, 450000, 67, 36.1, 36.1, null, 'Clinique Les Oliviers'],
    ['Audit énergétique — Hôtel Sahel Oran', 6, 'Selma Hadjadj', 'active', 'on_track', 980000, 380000, 160000, 67, 61.2, 61.2, null, 'Hôtel Sahel Oran'],
    ['Installation CVC — École privée Ibn Sina', 5, 'Farid Mansouri', 'planned', 'on_track', 5200000, 3500000, 0, 0, 32.7, 32.7, null, 'École privée Ibn Sina'],
    ['Audit énergétique — Centre Commercial El Bahia', 4, 'Amina Cherif', 'completed', 'done', 1450000, 520000, 480000, 100, 64.1, 66.9, null, 'Centre Commercial El Bahia'],
    ['Climatisation des bureaux — siège Banque Al Amana', 3, 'Farid Mansouri', 'completed', 'done', 3100000, 2000000, 1940000, 100, 35.5, 37.4, null, 'Banque Al Amana (siège)'],
    ['Démarrage facility management — Résidence Les Pins', 7, 'Amina Cherif', 'completed', 'done', 1600000, 1050000, 1000000, 100, 34.4, 37.5, null, 'Résidence Les Pins'],
  ].map(([name, ci, manager, status, schedule, value, est, actual, prog, pm, fm, blocker, customer]) => {
    const forecastCost = Math.round((value as number) * (1 - (fm as number) / 100));
    return { id: id('prj'), name, customer_id: custs[ci as number].id, customer, manager, status, schedule, contract_value: value, estimated_cost: est, actual_cost: actual, progressPct: prog, plannedMarginPct: pm, forecastMarginPct: fm, marginErosionPts: Math.round(((pm as number) - (fm as number)) * 10) / 10,
      forecastCost, blocker, dependency_supplier: blocker ? 'Froid Industriel Import' : null, due_on: ymd(int(-90, 40)), starts_on: ymd(int(60, 170)), milestones: 4, milestones_done: Math.round(((prog as number) / 100) * 4), milestones_late: schedule === 'late' ? 1 : 0, open_tasks: int(0, 5), problem_tasks: schedule === 'late' ? 2 : 0, invoiced: Math.round((value as number) * ((prog as number) / 100) * 0.8), completion_evidence: status === 'completed' ? 'PV de réception signé' : null, department: 'Opérations' };
  });
  const invoices = Array.from({ length: 40 }, (_, i) => { const c = i % 3 === 0 ? custs[0] : i % 3 === 1 ? custs[1] : pick(custs.slice(2)); const amount = c === custs[0] ? 640000 : c === custs[1] ? 420000 : int(45, 300) * 1000; const issued = Math.floor(i * 4.5); const paid = issued > 40 ? amount : issued > 28 && i !== 8 ? amount : 0;
    return { id: id('inv'), number: `INV-2026-${String(100 + i).padStart(4, '0')}`, customer: c.name, customer_id: c.id, project: null, issued_on: ymd(issued), due_on: ymd(issued - 30), amount, paid_amount: paid, status: paid >= amount ? 'paid' : 'issued', days_overdue: issued - 30 }; });
  const open = invoices.filter((x) => x.status !== 'paid').map((x) => ({ ...x, open: x.amount - x.paid_amount, paid: x.paid_amount }));
  const rec = { open, total: open.reduce((a, x) => a + x.open, 0), overdueTotal: open.filter((x) => x.days_overdue > 0).reduce((a, x) => a + x.open, 0), overdueCount: open.filter((x) => x.days_overdue > 0).length,
    aging: { not_due: open.filter((x) => x.days_overdue <= 0).reduce((a, x) => a + x.open, 0), '1_30': open.filter((x) => x.days_overdue > 0 && x.days_overdue <= 30).reduce((a, x) => a + x.open, 0), '31_60': open.filter((x) => x.days_overdue > 30 && x.days_overdue <= 60).reduce((a, x) => a + x.open, 0), '61_90': 0, over_90: 0 },
    customerDelays: [], paymentTrend: { recent_days_late: 8.6, earlier_days_late: 7.1 } };
  const weeks = [1550000, 1720000, 1480000, 1060000, 790000, 380000, 820000, 1260000, 1610000].map((b, i) => ({ from: ymd(-i * 7), to: ymd(-i * 7 - 6), inflow: int(0, 12) * 100000, outflow: int(0, 24) * 100000, balance: b }));
  const forecast = { start: { amount: 1546773, basis: 'last recorded balance plus money movements since', confidence: 'medium' }, horizonDays: 60, weeks, lowest: { balance: 380000, date: ymd(-35) }, totals: { inflow: 9420000, outflow: 9356800 }, confidence: 'medium', label: 'estimate',
    inflows: open.slice(0, 8).map((x) => ({ type: 'invoice', label: `${x.customer} · ${x.number}`, amount: x.open, date: ymd(-int(3, 50)), basis: 'due date + client’s average delay' })),
    outflows: [['Acompte IBS et G50 du trimestre', 1650000, -12], ['Salaires et charges sociales', 2150000, -14], ['Assurance flotte et RC pro (trimestre)', 380000, -5], ['Loyer bureaux et dépôt', 320000, -40], ['Froid Industriel Import', 1850000, -20], ['Salaires et charges sociales', 2150000, -44]].map(([label, amount, d]) => ({ type: 'expense', label, amount, date: ymd(d as number) })),
    assumptions: ['Starts from the last recorded cash balance plus recorded movements since.', 'Clients pay with their historical average delay; clients without history pay on the due date.', 'Monthly recurring costs repeat at the same amount.', 'New sales not yet invoiced are not included.'] };
  const depts = [['Direction', 'Karim Aït Ali', 2], ['Commercial', 'Yacine Djebbar', 4], ['Opérations', 'Farid Mansouri', 8], ['Finance', 'Samia Lounis', 2], ['RH & Administration', 'Nadia Ferhat', 1], ['Achats', 'Khaled Benali', 1]].map(([name, manager, people]) => ({ id: id('dep'), name, manager, people, open_tasks: int(1, 9), stuck_tasks: name === 'Opérations' ? 2 : 0, done_30d: int(2, 11), active_projects: name === 'Opérations' ? 4 : 0, objectives: 1 }));
  const staff: [string, string, string, string[]][] = [['Karim Aït Ali', 'Directeur général', 'Direction', ['stratégie']], ['Samia Lounis', 'Directrice financière', 'Finance', ['comptabilité', 'trésorerie', 'fiscalité']], ['Hakim Bensalem', 'Comptable', 'Finance', ['facturation', 'comptabilité']], ['Yacine Djebbar', 'Directeur commercial', 'Commercial', ['négociation', 'grands comptes']],
    ['Rym Kheddache', 'Chargée d’affaires', 'Commercial', ['prospection', 'devis']], ['Nassim Ouali', 'Chargé d’affaires', 'Commercial', ['prospection', 'hôtellerie']], ['Lamia Touati', 'Assistante commerciale', 'Commercial', ['devis', 'relation client']], ['Farid Mansouri', 'Directeur des opérations', 'Opérations', ['planification', 'CVC', 'gestion de projet']],
    ['Mourad Saidi', 'Technicien senior groupes électrogènes', 'Opérations', ['groupes électrogènes', 'diagnostic moteur']], ['Omar Zeghdoud', 'Technicien CVC', 'Opérations', ['CVC', 'froid']], ['Bilal Rezig', 'Technicien CVC', 'Opérations', ['CVC']], ['Sid Ali Khodja', 'Électricien', 'Opérations', ['électricité', 'tableaux électriques']],
    ['Riad Nait', 'Électricien', 'Opérations', ['électricité']], ['Kamel Hamdani', 'Technicien polyvalent', 'Opérations', ['plomberie', 'CVC']], ['Nadia Ferhat', 'Responsable RH & administration', 'RH & Administration', ['RH', 'administration', 'contrats']], ['Khaled Benali', 'Chargé des achats', 'Achats', ['achats', 'logistique']],
    ['Amina Cherif', 'Chargée qualité & projets', 'Opérations', ['qualité', 'gestion de projet', 'audit énergétique']], ['Selma Hadjadj', 'Analyste', 'Direction', ['analyse', 'audit énergétique', 'Excel']]];
  const people = staff.map(([full_name, job_title, department, skills]) => ({ id: id('emp'), full_name, job_title, department, skills, status: 'active', open_tasks: int(0, 6), critical_processes: full_name === 'Mourad Saidi' ? 1 : 0 }));
  const skillCount = new Map<string, number>(); people.forEach((p) => p.skills.forEach((k) => skillCount.set(k, (skillCount.get(k) ?? 0) + 1)));
  const rk = risks([
    { title: 'Rénovation électrique atelier 2 is behind schedule (waiting on Froid Industriel Import)', category: 'operational', severity: 'high', likelihood: 4, impact: 3, action: 'Escalate with Froid Industriel Import and line up an alternative source for the TGBT panels.', desc: '1 milestone late by 12 days; the TGBT panels are delayed by the supplier.', exposure: 420000, module: 'projects' },
    { title: 'Installation CVC — annexe Bab Ezzouar: margin heading from 34.2% to 26.8%', category: 'operational', severity: 'moderate', likelihood: 3, impact: 3, action: 'Review the material costs with the project manager and check for extra work to invoice.', desc: 'Costs so far 4.31 M DZD at 60% progress; forecast total cost 6.95 M DZD against an estimate of 6.25 M DZD.', exposure: 700000, module: 'projects' },
    { title: 'Cash dips to 380,000 DZD around ' + ymd(-35), category: 'financial', severity: 'moderate', likelihood: 3, impact: 3, action: 'Invoice the two finished milestones this week and move the TGBT payment after the 15th.', desc: 'Quarterly tax payment and salaries fall in the same week. The balance stays positive.', module: 'invoicing' },
    { title: '2 clients bring 46.8% of revenue', category: 'commercial', severity: 'moderate', likelihood: 3, impact: 3, action: 'Secure both renewals early and grow revenue from the next 5 clients.', desc: 'Groupe Hôtelier El Djazair (26%) and Clinique Les Oliviers (20.8%) over the last 6 months.', module: 'crm' },
    { title: 'Only Mourad Saidi can run "Diagnostic et réparation des groupes électrogènes"', category: 'hr', severity: 'low', likelihood: 2, impact: 3, action: 'Train a backup and document the process.', desc: 'A critical process (4/5) in Opérations with no trained backup.', module: 'team' },
    { title: '"Encaissements S2 : 26 M DZD" is 4.5% behind plan', category: 'strategic', severity: 'low', likelihood: 2, impact: 2, action: 'Follow up the 3 invoices due this month.', desc: 'Client payments received: 23.1 M DZD against an expected 24.2 M DZD at 93% of the period.', module: 'strategies' },
    { title: 'Check this date: Contrat_maintenance_Clinique_Les_Oliviers.pdf — renewal (38 days)', category: 'legal', severity: 'review', likelihood: null, impact: null, action: 'Open the document, confirm or correct the date, and decide who handles it.', desc: 'A date was found in an uploaded contract and has not been verified by a person.', module: 'data' },
  ]);
  return {
    custs, rk, projects, invoices, services, people, depts,
    sups: suppliers([['Froid Industriel Import', 'Compresseurs et pièces CVC', 2140000, 52.4, 1, 6, 620000], ['Câbles & Équipements Électriques', 'Matériel électrique', 1140000, 27.9, 0, 9, 0], ['Pièces Moteurs Diesel DZ', 'Pièces groupes électrogènes', 488000, 11.9, 0, 4, 96000], ['Location Nacelles Express', 'Location matériel', 320000, 7.8, 0, 3, 0]]),
    '/company/overview': () => ({ currency: 'DZD', money: { invoiced_90: 9600000, invoiced_prev_90: 8900000, collected_90: 8700000, expenses_90: 8300000 }, cash: { position: forecast.start, lowest: forecast.lowest, weeks },
      receivables: { total: rec.total, overdueTotal: rec.overdueTotal, overdueCount: rec.overdueCount, paymentTrend: rec.paymentTrend },
      projects: { active: 4, late: 1, blocked: 1, eroding: 1, list: projects.filter((p) => p.status === 'active') },
      crm: { stages: [['new', 2, 770000], ['qualified', 3, 2250000], ['proposal', 2, 3300000], ['negotiation', 1, 3800000]].map(([stage, leads, value]) => ({ stage, leads, value })), renewals: [{ id: 'r1', customer: 'Groupe Hôtelier El Djazair', days_left: 70 }, { id: 'r2', customer: 'Clinique Les Oliviers', days_left: 38 }], top2SharePct: 46.8 },
      departments: depts, objectives: [
        { id: 'o1', title: 'Chiffre d’affaires facturé S2 : 30 M DZD', metric: 'revenue', target_value: 30000000, current: 28300000, basis: 'Invoiced in the period', elapsedPct: 93, expectedNow: 27900000, progressPct: 94, gapVsPlanPct: 1.4, status_calc: 'on_track', department: 'Direction', status: 'active' },
        { id: 'o2', title: 'Encaissements S2 : 26 M DZD', metric: 'collected_cash', target_value: 26000000, current: 23100000, basis: 'Client payments received in the period', elapsedPct: 93, expectedNow: 24200000, progressPct: 89, gapVsPlanPct: -4.5, status_calc: 'behind', department: 'Finance', status: 'active' },
        { id: 'o3', title: '85 % des projets livrés à temps', metric: 'project_on_time_pct', target_value: 85, current: 88, basis: 'Projects completed by their due date', elapsedPct: 93, expectedNow: 84, progressPct: 100, gapVsPlanPct: 19, status_calc: 'on_track', department: 'Opérations', status: 'active' }],
      risks: rk.slice(0, 6), pendingDecisions: 1, opportunities: [{ id: 'op1', title: 'Renew the 4-hotel HVAC contract 40 days early', impact_low: 7680000, impact_high: 7680000, impact_currency: 'DZD', confidence: 0.8, status: 'new' }, { id: 'op2', title: 'Grow energy audits: 8 new leads in 90 days', impact_low: 1500000, impact_high: 3000000, impact_currency: 'DZD', confidence: 0.6, status: 'new' }],
      access: {} }),
    '/crm/overview': () => ({ stages: [['new', 2, 770000], ['qualified', 3, 2250000], ['proposal', 2, 3300000], ['negotiation', 1, 3800000], ['won', 2, 1820000], ['lost', 2, 7300000]].map(([stage, leads, value]) => ({ stage, leads, value })),
      leads: [['Hôtel Constantine Centre', 'proposal', 1200000, 'Audit énergétique', 'Nassim Ouali'], ['Usine Agroalimentaire Boufarik', 'qualified', 950000, 'Audit énergétique', 'Rym Kheddache'], ['Clinique Dentaire Ben Aknoun', 'new', 420000, 'Audit énergétique', 'Rym Kheddache'], ['Groupe Scolaire El Feth', 'negotiation', 3800000, 'Installation de climatisation', 'Yacine Djebbar'],
        ['Mairie de Bordj El Kiffan', 'proposal', 2100000, 'Facility management multi-technique', 'Yacine Djebbar'], ['Bureaux Tour Atlantis', 'qualified', 780000, 'Audit énergétique', 'Nassim Ouali'], ['Pharmacie Grossiste Rouiba', 'new', 350000, 'Audit énergétique', 'Lamia Touati'], ['Hôtel Les Andalouses', 'won', 1100000, 'Audit énergétique', 'Nassim Ouali'],
        ['Data center Hydra', 'lost', 6400000, 'Facility management multi-technique', 'Yacine Djebbar'], ['Laboratoire Analyses Kouba', 'qualified', 520000, 'Audit énergétique', 'Lamia Touati']].map(([company, stage, value, service, owner]) => ({ id: id('lead'), company, stage, value, service, owner, expected_close: ymd(-int(10, 50)), lost_reason: stage === 'lost' ? 'Prix jugé trop élevé' : null })),
      concentration: { total: 21500000, months: 6, top2SharePct: 46.8, hhi: 1180, customers: custs.slice(0, 10).map((c, i) => ({ id: c.id, name: c.name, revenue: [5590000, 4470000, 2100000, 1950000, 1600000, 1380000, 1210000, 1100000, 1050000, 1050000][i], sharePct: [26, 20.8, 9.8, 9.1, 7.4, 6.4, 5.6, 5.1, 4.9, 4.9][i] })) },
      renewals: [{ id: 'r1', customer: 'Groupe Hôtelier El Djazair', title: 'Maintenance préventive CVC — 4 hôtels', value: 640000, billing: 'monthly', key_date: ymd(-70), days_left: 70 }, { id: 'r2', customer: 'Clinique Les Oliviers', title: 'Facility management multi-technique', value: 420000, billing: 'monthly', key_date: ymd(-38), days_left: 38 }],
      quietClients: custs.slice(10, 16).map((c) => ({ id: c.id, name: c.name, last_contact: null })) }),
    '/contracts': () => [['Groupe Hôtelier El Djazair', 'Maintenance préventive CVC — 4 hôtels', 'Maintenance préventive CVC (contrat)', 640000, 'monthly', 'active', -40], ['Clinique Les Oliviers', 'Facility management multi-technique', 'Facility management multi-technique', 420000, 'monthly', 'active', -38],
      ['Usine Textile Sidi Moussa', 'Maintenance groupes électrogènes', 'Maintenance groupes électrogènes (contrat)', 210000, 'monthly', 'active', -150], ['Groupe Hôtelier El Djazair', 'Installation CVC — annexe hôtel Bab Ezzouar', 'Installation de climatisation', 9500000, 'one_off', 'active', -40],
      ['Usine Textile Sidi Moussa', 'Rénovation électrique atelier 2', 'Dépannage électrique', 4200000, 'one_off', 'active', -10], ['Hôtel Sahel Oran', 'Audit énergétique hôtel', 'Audit énergétique', 980000, 'one_off', 'active', -30],
      ['Centre Commercial El Bahia', 'Audit énergétique du centre commercial', 'Audit énergétique', 1450000, 'one_off', 'expired', 60], ['Banque Al Amana (siège)', 'Climatisation des bureaux du siège', 'Installation de climatisation', 3100000, 'one_off', 'expired', 70]]
      .map(([customer, title, service, value, billing, status, d]) => ({ id: id('ctr'), customer, title, service, value, billing, status, starts_on: ymd(200), renewal_on: billing === 'monthly' ? ymd(d as number) : null, ends_on: ymd(d as number) })),
    '/finance/company': () => ({ receivables: rec, forecast, monthly: Array.from({ length: 6 }, (_, i) => ({ month: ymd((5 - i) * 30).slice(0, 7), invoiced: int(28, 42) * 100000, collected: int(20, 38) * 100000, expenses: int(29, 33) * 100000 })),
      expenses: [['wages', 12900000], ['subcontracting', 1800000], ['transport', 1680000], ['rent', 1920000], ['insurance', 380000], ['software', 288000]].map(([category, total]) => ({ category, total })), obligations: null,
      projectMargins: projects.map((p) => ({ id: p.id, name: p.name, contract_value: p.contract_value, planned: p.plannedMarginPct, forecast: p.forecastMarginPct, erosion: p.marginErosionPts })), services,
      definitions: { invoiced: 'Invoices issued (revenue billed).', collected: 'Client payments received.', expected: 'Open invoices with the date each client usually pays.', estimate: 'Forecasts are estimates based on recorded history.' } }),
    '/hr/overview': () => ({ processes: [['Diagnostic et réparation des groupes électrogènes', 4, 'Opérations', 'Mourad Saidi', 0, null], ['Approvisionnement compresseurs et tableaux électriques', 4, 'Achats', 'Khaled Benali', 1, 'Froid Industriel Import'], ['Facturation mensuelle des contrats', 4, 'Finance', 'Hakim Bensalem', 1, null],
      ['Planification des interventions', 4, 'Opérations', 'Farid Mansouri', 1, null], ['Réponse aux appels d’offres', 3, 'Commercial', 'Yacine Djebbar', 1, null]].map(([name, criticality, department, owner, backups, supplier]) => ({ id: id('proc'), name, criticality, department, owner, backups, supplier })),
      departments: depts, people, singlePersonSkills: [...skillCount].filter(([, c]) => c === 1).map(([k]) => k), note: 'Task counts describe workload, not productivity. Payroll is out of scope.' }),
    '/services': () => services,
  };
}

export const DATA = { shop: shop(), ecommerce: ecom(), sme: sme() };
