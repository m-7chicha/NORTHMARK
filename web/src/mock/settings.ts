/**
 * Mock fixtures for the "Team & settings" area: Files & Imports (intake + records + history + quality),
 * Connected Platforms, Performance, Business Profile and the Administration tabs.
 * State (uploads, connections) lives for the browser session only.
 */
import { COMPANIES, iso, ymd, type ProfileId } from './personas';
import * as AI from './ai';
import { clientInsight } from './client-insight';

const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
let seq = 0;
const nid = (p: string) => `${p}-${(++seq).toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`.slice(0, 36);

// ───────────────────────── Files ─────────────────────────
type FileSeed = [name: string, status: string, domain: string, entity: string | null, rows: number, daysAgo: number, opts?: { sensitive?: boolean; reason?: string; reasons?: string[]; doc?: string; conf?: number; by?: string; dup?: number; invalid?: number }];
const FILES: Record<ProfileId, FileSeed[]> = {
  shop: [
    ['Photo ticket fournisseur Benali.jpg', 'needs_review', 'suppliers', 'expense', 6, 0.1, { reasons: ['The total on the photo (17,110 DZD) does not match the sum of the lines (17,410 DZD).', 'The date is partly hidden; we read 14/12.'], conf: 0.71 }],
    ['Comptage stock rayon boissons.xlsx', 'ready_to_import', 'products', 'inventory', 22, 0.4, { conf: 0.94, dup: 2 }],
    ['Ventes caisse décembre.xlsx', 'imported', 'sales', 'transaction', 1250, 3, { conf: 0.98, dup: 14 }],
    ['Liste clients fidèles.csv', 'imported', 'customers', 'customer', 12, 9, { conf: 0.97 }],
    ['Catalogue produits et prix.xlsx', 'imported', 'products', 'product', 18, 16, { conf: 0.99 }],
    ['Charges novembre.xlsx', 'imported', 'finance', 'expense', 10, 21, { conf: 0.95 }],
    ['Facture Laiterie BC-4471.pdf', 'imported', 'suppliers', null, 0, 24, { doc: 'supplier_invoice', conf: 0.9 }],
    ['Relevé bancaire BNA novembre.pdf', 'imported', 'finance', null, 0, 26, { sensitive: true, doc: 'bank_statement', conf: 0.93 }],
    ['IMG_2207.HEIC', 'failed', 'unknown', null, 0, 30, { reason: 'The photo is too blurry to read. Take it again in good light, flat on a table.' }],
  ],
  ecommerce: [
    ['Rapido Colis — relevé règlement S50.pdf', 'needs_review', 'finance', null, 0, 0.2, { doc: 'courier_settlement', reasons: ['The settlement total is 4,500 DZD lower than the delivered COD orders it lists.'], conf: 0.82 }],
    ['TikTok Ads — rapport novembre.xlsx', 'ready_to_import', 'marketing', 'expense', 30, 0.6, { conf: 0.91 }],
    ['Commandes boutique — export 1-15 déc.csv', 'imported', 'sales', 'transaction', 256, 2, { conf: 0.99, dup: 31 }],
    ['Meta Ads — dépenses quotidiennes.csv', 'imported', 'marketing', 'expense', 90, 5, { conf: 0.96 }],
    ['Catalogue produits Nova.xlsx', 'imported', 'products', 'product', 11, 12, { conf: 0.99 }],
    ['Facture AliSource Import #A-2291.pdf', 'imported', 'suppliers', null, 0, 14, { doc: 'supplier_invoice', conf: 0.88 }],
    ['Clients — export boutique.csv', 'imported', 'customers', 'customer', 20, 18, { conf: 0.97, invalid: 2 }],
    ['capture_ecran_whatsapp.png', 'rejected', 'general', null, 0, 20, { reason: 'Marked as not useful by Lina K.: personal conversation.' }],
  ],
  sme: [
    ['Contrat_maintenance_Clinique_Les_Oliviers.txt', 'needs_review', 'legal', null, 0, 0.3, { doc: 'contract', sensitive: true, reasons: ['A renewal date (in 38 days) was found and needs a person to confirm it.', 'Penalty clause detected: 2% per day of delay.'], conf: 0.77 }],
    ['Factures émises S2 2026.xlsx', 'ready_to_import', 'finance', 'transaction', 40, 0.8, { conf: 0.95, dup: 6 }],
    ['Grand livre — novembre.xlsx', 'imported', 'finance', 'expense', 214, 4, { conf: 0.97, sensitive: true }],
    ['Pipeline commercial CRM.csv', 'imported', 'sales', 'customer', 20, 7, { conf: 0.93 }],
    ['Bons de commande Froid Industriel.pdf', 'imported', 'suppliers', null, 0, 11, { doc: 'purchase_order', conf: 0.9 }],
    ['Organigramme et fiches de poste.pdf', 'imported', 'hr', null, 0, 19, { doc: 'org_chart', sensitive: true, conf: 0.86 }],
    ['Fiches de paie novembre.zip', 'imported', 'hr', null, 0, 22, { sensitive: true, doc: 'payslips', conf: 0.92 }],
    ['scan_PV_reception_illisible.pdf', 'failed', 'unknown', null, 0, 27, { reason: 'The scan has no readable text. Scan it again at 300 dpi or upload the original PDF.' }],
  ],
};
const BY: Record<ProfileId, string[]> = { shop: ['Samir Boudiaf', 'Fatima Zahra Mekki'], ecommerce: ['Lina Kaci', 'Sofiane Rahmani'], sme: ['Karim Aït Ali', 'Hakim Bensalem', 'Nadia Ferhat'] };

function buildFile(p: ProfileId, s: FileSeed, i: number) {
  const [name, status, domain, entity, rows, days, o = {}] = s;
  const created = iso(Math.floor(days), 9 + (i % 8));
  const by = o.by ?? BY[p][i % BY[p].length];
  const dup = o.dup ?? 0, invalid = o.invalid ?? 0;
  const stats = entity ? (status === 'imported' ? [{ status: 'imported', n: rows - dup - invalid }, { status: 'duplicate', n: dup }, { status: 'invalid', n: invalid }] : [{ status: 'pending', n: rows - dup - invalid }, { status: 'duplicate', n: dup }, { status: 'invalid', n: invalid }]).filter((x) => x.n) : [];
  const ext = name.split('.').pop()!.toLowerCase();
  return {
    id: `file-${p}-${i}`, original_name: name, status, domain, target_entity: entity, doc_type: o.doc ?? (entity ? 'table' : 'document'), record_count: rows, sensitive: !!o.sensitive, created_at: created, uploaded_by_name: by, parent_file_id: null,
    status_reason: o.reason ?? (status === 'needs_review' ? 'A few things need a quick check.' : null), confidence: o.conf ?? null, recordStats: stats, review_reasons: o.reasons ?? [], ai_use_allowed: !o.sensitive, update_records_allowed: !!entity,
    classifier: 'rules + AI', detected_format: ext, detected_mime: ext === 'pdf' ? 'application/pdf' : ext === 'csv' ? 'text/csv' : ext.startsWith('xls') ? 'application/vnd.ms-excel' : 'image/' + ext, sha256: (name.length * 2654435761).toString(16).padEnd(64, 'a3f9'),
    scan_result: { verdict: 'clean', engines: ['ClamAV'] }, children: [], duplicate_of: null,
    datasets: status === 'imported' && entity ? [{ imported_count: rows - dup - invalid, duplicate_count: dup }] : [],
    mapping: entity ? { rationale: [`Column names match a list of ${entity} records.`, 'Dates and amounts were found in every row.'], columns: { Date: 'occurred_at', Montant: 'amount', Désignation: 'description' } } : null,
    extraction: entity ? { tables: [{ name: 'Feuille1', rowCount: rows, headers: ['Date', 'Désignation', 'Montant'], sample: [{ Date: ymd(2), Désignation: 'Exemple ligne 1', Montant: '1 250' }, { Date: ymd(3), Désignation: 'Exemple ligne 2', Montant: '3 400' }] }], warnings: invalid ? [`${invalid} rows have a missing amount.`] : [] }
      : status === 'failed' ? null : { text: `${name}\n\n(Texte extrait du document — aperçu de démonstration.)`, entities: { dates: [ymd(-38)], amounts: ['420 000 DZD'], organisations: [COMPANIES[p].name] } },
    events: [{ to_status: 'received', message: null, created_at: created, actor_name: by, actor_type: 'user' }, { to_status: 'extracting', message: 'Security check passed', created_at: created, actor_type: 'system' }, { to_status: status, message: o.reason ?? null, created_at: created, actor_type: 'system' }],
  };
}
const FILE_STATE: Partial<Record<ProfileId, any[]>> = {};
const files = (p: ProfileId) => (FILE_STATE[p] ??= FILES[p].map((s, i) => buildFile(p, s, i)));
const FLOW = ['received', 'extracting', 'classifying', 'validating'];
/** Uploaded files move through reading stages on a timer, then land in "ready" or "needs review". */
function advance(f: any) {
  if (!f._started) return f;
  const step = Math.floor((Date.now() - f._started) / 1400);
  if (step < FLOW.length) f.status = FLOW[step];
  else if (FLOW.includes(f.status)) { f.status = f._final; f.domain = f._domain; f.target_entity = f._entity; f.confidence = 0.9; f.recordStats = f._entity ? [{ status: 'pending', n: f.record_count }] : []; }
  return f;
}
function guess(name: string): [string, string | null, number] {
  const n = name.toLowerCase();
  if (/vente|sales|caisse|commande|order/.test(n)) return ['sales', 'transaction', 120];
  if (/stock|inventaire|comptage/.test(n)) return ['products', 'inventory', 24];
  if (/produit|catalog|prix|product/.test(n)) return ['products', 'product', 30];
  if (/client|customer/.test(n)) return ['customers', 'customer', 15];
  if (/charge|depense|dépense|expense|facture|invoice/.test(n)) return ['finance', 'expense', 12];
  if (/contrat|contract/.test(n)) return ['legal', null, 0];
  return n.match(/\.(csv|xlsx?|ods)$/) ? ['general', 'transaction', 40] : ['general', null, 0];
}

// ───────────────────────── Records ─────────────────────────
function records(p: ProfileId, D: any, entity: string): any[] {
  const src = (i: number) => (i % 4 === 3 ? { source_connection_id: 'conn-1' } : i % 4 === 2 ? {} : { source_file_id: `file-${p}-${2 + (i % 3)}` });
  const items = D.items ?? D.services ?? [];
  switch (entity) {
    case 'transactions': return (D.sales ?? D.orders ?? D.invoices ?? (D['/sales']?.() ?? [])).slice(0, 120).map((x: any, i: number) => ({ id: x.id, occurred_at: x.occurred_at ?? x.ordered_at ?? x.issued_on, external_ref: x.external_ref ?? x.number ?? `T-${4000 + i}`, customer: x.customer ?? null, total_amount: x.total ?? x.amount, lines: x.lines?.length ?? x.items ?? 1, channel: x.channel ?? (p === 'shop' ? 'in_store' : p === 'sme' ? 'invoice' : 'online'), branch: p === 'shop' ? 'Magasin principal' : null, currency: 'DZD', ...src(i) }));
    case 'customers': return (D.custs ?? []).map((c: any, i: number) => ({ ...c, country: 'Algérie', ...src(i) }));
    case 'products': return items.map((x: any, i: number) => ({ id: x.id, name: x.name, sku: x.sku ?? null, category: x.category, unit_price: x.price, unit_cost: x.cost ?? x.unit_cost, currency: 'DZD', ...src(i) }));
    case 'expenses': return (D.expenses?.length ? D.expenses : [['wages', 'Salaires', 2150000], ['rent', 'Loyer', 320000], ['transport', 'Carburant', 140000], ['software', 'Logiciels', 24000]].map(([category, description, amount], i) => ({ id: `ex-${i}`, occurred_at: iso(i * 7), category, description, amount }))).map((x: any, i: number) => ({ ...x, currency: 'DZD', ...src(i) }));
    case 'suppliers': return (D.sups ?? []).map((s: any, i: number) => ({ ...s, country: 'Algérie', ...src(i) }));
    case 'inventory': return (D.items ?? []).map((x: any, i: number) => ({ id: 'inv-' + x.id, product: x.name, sku: x.sku, quantity: x.qty, as_of: iso(i % 5), branch: p === 'shop' ? 'Magasin principal' : 'Entrepôt', ...src(i) }));
    case 'documents': return files(p).filter((f) => !f.target_entity && f.status === 'imported').map((f) => ({ id: f.id, title: f.original_name, domain: f.domain, doc_type: f.doc_type?.replace(/_/g, ' '), sensitive: f.sensitive, created_at: f.created_at, source_file_id: f.id }));
  }
  return [];
}

// ───────────────────────── Connected platforms ─────────────────────────
type Provider = { id: string; name: string; category: string; dataTypes: string[]; blurb: string; unlocks: string[]; recommended?: string; setupMinutes: number; authMethod?: string; scopes: string[]; popular?: boolean };
const P = (id: string, name: string, category: string, dataTypes: string[], blurb: string, unlocks: string[], setupMinutes = 2, extra: Partial<Provider> = {}): Provider => ({ id, name, category, dataTypes, blurb, unlocks, setupMinutes, scopes: dataTypes.map((d) => `read_${d}`), ...extra });
const DIRECTORY: Provider[] = [
  P('pos_caisse', 'Till / POS (caisse)', 'pos', ['transaction', 'product', 'inventory'], 'Every sale from your till arrives by itself — no more end-of-day typing.', ['Live sales on your home page', 'Automatic low-stock alerts', 'Best-seller ranking'], 3),
  P('square', 'Square POS', 'pos', ['transaction', 'product', 'customer'], 'Bring in till sales, products, customers and your store locations.', ['Sales by hour and by day', 'Customer visit history'], 3),
  P('shopify', 'Shopify', 'ecommerce', ['transaction', 'product', 'customer', 'inventory'], 'Bring in your online orders, products and customers automatically.', ['Order funnel and delivery rates', 'Product profitability', 'Customer lifetime value'], 2),
  P('woocommerce', 'WooCommerce', 'ecommerce', ['transaction', 'product', 'customer'], 'Connect your WordPress store to follow orders and products.', ['Order funnel', 'Product profitability'], 4),
  P('youcan', 'YouCan', 'ecommerce', ['transaction', 'product', 'customer'], 'Popular store builder in North Africa — orders and COD status.', ['COD confirmation tracking', 'Order funnel'], 2),
  P('meta_ads', 'Facebook & Instagram Ads', 'social_ads', ['expense'], 'What you spend on Facebook and Instagram ads, day by day, per campaign.', ['Real profit per campaign (after delivery)', 'Wasted ad spend alerts'], 2),
  P('tiktok_ads', 'TikTok Ads', 'social_ads', ['expense'], 'Spend, clicks and results of your TikTok campaigns.', ['Compare TikTok vs Meta on delivered orders'], 2),
  P('instagram', 'Instagram page', 'social_ads', ['customer'], 'Reach, engagement and messages from your Instagram page.', ['Best posting times', 'Which posts bring orders'], 1),
  P('google_business', 'Google Business Profile', 'social_ads', ['customer'], 'Reviews, calls and direction requests from Google Maps.', ['Reputation score', 'Alerts on bad reviews'], 2),
  P('whatsapp_business', 'WhatsApp Business', 'messaging', ['customer'], 'Customer conversations and order confirmations in one place.', ['Faster COD confirmation', 'Customer follow-up reminders'], 3),
  P('yalidine', 'Yalidine', 'delivery', ['transaction'], 'Shipment status, failed deliveries and COD settlements.', ['Delivery failure by region', 'COD reconciliation'], 3),
  P('rapido_colis', 'Rapido Colis', 'delivery', ['transaction'], 'Tracking and settlement statements from Rapido Colis.', ['COD reconciliation', 'Late settlement alerts'], 3),
  P('baridimob', 'BaridiMob / CCP', 'payments', ['transaction'], 'Incoming transfers and payments on your postal account.', ['Cash position without typing', 'Match payments to invoices'], 4),
  P('cib_edahabia', 'CIB / Edahabia card payments', 'payments', ['transaction'], 'Card payments from your terminal or payment page.', ['Card vs cash share', 'Daily settlement check'], 4),
  P('bank_feed', 'Bank account (statement feed)', 'payments', ['transaction', 'expense'], 'Bank movements arrive daily so cash and costs stay current.', ['60-day cash forecast', 'Unpaid invoice matching'], 5),
  P('google_sheets', 'Google Sheets', 'files', ['transaction', 'product', 'expense', 'customer'], 'Keep using your spreadsheets — we read them every night.', ['No double entry', 'Changes picked up automatically'], 2),
  P('google_drive', 'Google Drive folder', 'files', ['expense', 'supplier'], 'Drop invoices and receipts into a folder; we read and file them.', ['Supplier price change alerts', 'Expense tracking without typing'], 2),
  P('csv_excel', 'Files (Excel, CSV, PDF, photos)', 'files', ['transaction', 'product', 'customer', 'expense', 'supplier', 'inventory'], 'Upload exports from any system. Works with every tool that can save a spreadsheet.', ['Everything — at your own pace'], 1, { authMethod: 'file_upload' }),
  P('quickbooks', 'QuickBooks', 'accounting', ['transaction', 'expense', 'supplier', 'customer'], 'Invoices, bills and payments from your accounting.', ['Receivables ageing', 'Cash forecast'], 5),
  P('odoo', 'Odoo', 'accounting', ['transaction', 'expense', 'supplier', 'customer', 'product'], 'Sales, purchases, invoices and stock from Odoo.', ['Full company picture', 'Project margin tracking'], 8),
  P('hubspot', 'HubSpot CRM', 'crm', ['customer'], 'Deals, contacts and companies from your CRM.', ['Pipeline forecast', 'Client similarity map'], 4),
  P('google_calendar', 'Google Calendar', 'team', ['customer'], 'Meetings with clients and team availability.', ['Client contact frequency', 'Quiet client alerts'], 1),
];
const RECO: Record<ProfileId, Record<string, string>> = {
  shop: { pos_caisse: 'You type 44 sales a day by hand — a till connection saves about 40 minutes daily.', google_drive: 'You photographed 6 supplier invoices this month. A shared folder files them automatically.', baridimob: '14% of your sales are not cash. This shows them without typing.', google_business: 'Most corner-shop customers find you on Google Maps.' },
  ecommerce: { yalidine: '10% of deliveries fail. Live tracking shows where, before you pay for ads there.', whatsapp_business: '4 orders are waiting for confirmation. Confirming in WhatsApp is 3× faster.', tiktok_ads: 'Your TikTok connection stopped 6 days ago — reconnect to keep profit per campaign right.', instagram: 'Reels bring 3× more reach than posts for you.' },
  sme: { bank_feed: 'Cash may go negative in 41 days. A bank feed keeps the forecast exact.', hubspot: 'Your pipeline lives in a CSV. A CRM link keeps deals and the client map current.', google_calendar: '6 clients have had no contact for 60+ days. Meetings fill this in automatically.', quickbooks: '58% of receivables are overdue. Invoice sync flags each late payer.' },
};
const START: Record<ProfileId, [string, string, string, number, string | null][]> = {
  shop: [['google_sheets', 'connected', 'Cahier de caisse (Google Sheets)', 35, null], ['csv_excel', 'connected', 'Uploads', 180, null]],
  ecommerce: [['shopify', 'connected', 'nova-store.myshopify.com', 12, null], ['meta_ads', 'connected', 'Nova Store — compte publicitaire', 50, null], ['tiktok_ads', 'expired', 'Nova Store — TikTok Ads', 60 * 24 * 6, 'Access token expired — reconnect the account.'], ['rapido_colis', 'connected', 'Compte pro Rapido', 90, null]],
  sme: [['google_sheets', 'connected', 'Suivi projets 2026', 120, null], ['google_drive', 'connected', 'Dossier Factures fournisseurs', 240, null], ['quickbooks', 'connected', 'Atlas Services SARL', 60 * 30, 'The platform did not answer (timeout).']],
};
const CONN: Partial<Record<ProfileId, any[]>> = {};
const RECS = [1250, 18, 12, 214, 90, 256, 40, 33];
function makeConn(p: ProfileId, prov: Provider, status: string, account: string, mins: number, err: string | null, i: number) {
  return { id: `conn-${p}-${prov.id}`, provider_id: prov.id, status, external_account: account, data_types: prov.dataTypes, can_write: false, last_success_at: minsAgo(mins), last_error: err, scopes: prov.scopes, sync_interval_minutes: 360, created_at: iso(30 + i * 5), revoked_at: null,
    records_synced: RECS[i % RECS.length] * (i + 1), health: status === 'connected' ? 100 - i * 3 : status === 'expired' ? 40 : 20,
    runs: Array.from({ length: 5 }, (_, k) => ({ kind: k ? 'incremental' : 'full', status: status === 'connected' || k > 0 ? 'succeeded' : 'failed', started_at: minsAgo(mins + k * 360) })) };
}
const conns = (p: ProfileId) => (CONN[p] ??= START[p].map(([pid, st, acc, m, err], i) => makeConn(p, DIRECTORY.find((d) => d.id === pid)!, st, acc, m, err, i)));
const directory = (p: ProfileId) => DIRECTORY.map((d) => ({ ...d, recommended: RECO[p][d.id] ?? null }))
  .sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended));

// ───────────────────────── Everything else ─────────────────────────
const KPI_SERIES: Record<ProfileId, [string, number][]> = { shop: [['revenue', 129000], ['gross_margin_pct', 22.4], ['avg_order_value', 420]], ecommerce: [['revenue', 722000], ['delivery_rate_pct', 86.8], ['avg_order_value', 4609]], sme: [['revenue', 2900000], ['gross_margin_pct', 34], ['collected_cash', 2400000]] };
const EVAL: Record<ProfileId, [string, string, number, number][]> = {
  shop: [['Put coffee and sugar together near the till', 'revenue', 118500, 127300], ['Order milk twice a week instead of once', 'gross_margin_pct', 21.1, 22.4]],
  ecommerce: [['Confirm Constantine orders by phone before shipping', 'delivery_rate_pct', 78.2, 86.8], ['Move 30% of budget to retargeting', 'avg_order_value', 4310, 4609]],
  sme: [['Weekly reminders on overdue invoices', 'collected_cash', 1900000, 2400000], ['Price energy audits per m²', 'gross_margin_pct', 58, 63]],
};
const FACTS: Record<ProfileId, [string, string, boolean][]> = {
  shop: [['Opening hours', '7:00 – 22:00, every day except Friday morning', true], ['Busiest day', 'Thursday evening', true], ['Main supplier for dairy', 'Laiterie Distribution Centre', true], ['Credit to customers', 'Only regular families, max 5,000 DZD', false]],
  ecommerce: [['Delivery promise', '48h in Alger, 3–5 days elsewhere', true], ['Main audience', 'Women 20–35, big cities', true], ['Return policy', 'Exchange within 7 days', true], ['COD share', 'About 87% of orders', false]],
  sme: [['Core business', 'HVAC, electrical and generator maintenance for hotels, clinics and industry', true], ['Payment terms', '30 days end of month', true], ['Regions served', 'Alger, Blida, Oran', true], ['Largest client', 'Groupe Hôtelier El Djazair', false]],
};
const PROFILE: Record<ProfileId, any> = {
  shop: { industry: 'Neighbourhood grocery (supérette)', businessModels: ['Retail', 'Cash sales'], salesChannels: ['In store', 'Phone orders for regulars'], existingTools: ['Notebook', 'Google Sheets', 'Calculator'], productsServices: 'Dairy, drinks, groceries, snacks and cleaning products — about 400 references.', targetCustomers: 'Families living within 500 m, workers on their way to work, students.', website: '', description: 'Family-run corner shop open 7 days a week in Bab Ezzouar.', city: 'Alger (Bab Ezzouar)', objectives: ['Raise average basket to 500 DZD', 'Never run out of milk and water', 'Cut slow stock by half'] },
  ecommerce: { industry: 'Online store — gadgets, beauty and home', businessModels: ['E-commerce', 'Cash on delivery'], salesChannels: ['Online store', 'Instagram', 'TikTok', 'WhatsApp'], existingTools: ['Shopify', 'Meta Ads', 'TikTok Ads', 'Rapido Colis', 'Google Sheets'], productsServices: '11 products: audio, beauty, home and accessories, mostly imported from Asia.', targetCustomers: 'Women 20–35 in big cities, gift buyers, young professionals.', website: 'nova-store.example', description: 'Online store shipping to 48 wilayas with cash on delivery.', city: 'Alger', objectives: ['Delivery rate above 88%', 'Positive profit on every campaign', 'Second acquisition channel at 30% of orders'] },
  sme: { industry: 'Technical services — HVAC, electrical, generators', businessModels: ['B2B services', 'Maintenance contracts', 'Projects'], salesChannels: ['Direct sales', 'Tenders', 'Referrals'], existingTools: ['Excel', 'QuickBooks', 'Google Drive', 'WhatsApp'], productsServices: 'Preventive maintenance contracts, installation projects, energy audits and facility management.', targetCustomers: 'Hotels, clinics, schools, factories and offices in Alger and Oran.', website: 'atlas-services.example', description: 'Technical services company with 18 staff, founded in 2014.', city: 'Alger (Hydra)', objectives: ['Invoiced revenue S2: 30 M DZD', 'Collections S2: 26 M DZD', '85% of projects on time'] },
};
const BRANCHES: Record<ProfileId, [string, string, boolean][]> = { shop: [['Magasin principal', 'Cité 1200 logements, Bab Ezzouar', true], ['Réserve (arrière-boutique)', 'Même adresse', true]], ecommerce: [['Entrepôt Alger', 'Zone d’activité Oued Smar', true], ['Point relais Oran', 'Hai Es Salam', false]], sme: [['Siège — Hydra', 'Rue des Frères Oughlis, Hydra', true], ['Dépôt — Rouiba', 'Zone industrielle Rouiba', true], ['Antenne Oran', 'Bir El Djir', true]] };
const TEAM: Record<ProfileId, [string, string, string, string, number][]> = {
  shop: [['Yacine Hamdi', 'yacine@elamel.test', 'cashier', 'Cashier', 2], ['Fatima Zahra Mekki', 'fatima@elamel.test', 'staff', 'Shelves & stock', 0.2]],
  ecommerce: [['Ryad', 'ryad@novastore.test', 'support', 'Order confirmation', 0.1], ['Meriem', 'meriem@novastore.test', 'marketing', 'Marketing', 1], ['Comptable externe', 'cabinet@compta.test', 'viewer', 'Accountant (read only)', 6]],
  sme: [['Samia Lounis', 'samia@atlas.test', 'manager', 'Finance manager', 0.3], ['Yacine Djebbar', 'yacine@atlas.test', 'manager', 'Sales manager', 1], ['Farid Mansouri', 'farid@atlas.test', 'manager', 'Operations manager', 0.1], ['Hakim Bensalem', 'hakim@atlas.test', 'staff', 'Accountant', 2], ['Nadia Ferhat', 'nadia@atlas.test', 'staff', 'HR & admin', 4]],
};
const AUDIT: [string, string, string, string, number][] = [['user', 'intake.file.uploaded', 'file', 'success', 6], ['system', 'integration.sync.completed', 'connection', 'success', 35], ['ai', 'ai.analysis.ran', 'ai_job', 'success', 70], ['user', 'stock.count.recorded', 'product', 'success', 180], ['ai', 'ai.action.prepare', 'task', 'denied', 240],
  ['user', 'data.import.completed', 'dataset', 'success', 60 * 24 * 3], ['integration', 'integration.token.expired', 'connection', 'failed', 60 * 24 * 6], ['user', 'member.invited', 'member', 'success', 60 * 24 * 8], ['user', 'settings.risk.updated', 'settings', 'success', 60 * 24 * 12], ['system', 'risk.evaluation.ran', 'risk', 'success', 60 * 9]];
const AI_MODULES = ['overview', 'data', 'finance', 'customers', 'products', 'market', 'opportunities', 'strategies', 'tasks', 'integrations'];

/** Returns the mock response, or undefined when the path is not part of this area. */
export function settingsMock(p: ProfileId, method: string, path: string, q: URLSearchParams, D: any, body: any): any {
  const seg = path.split('/').filter(Boolean);
  const c = COMPANIES[p];
  const owner = c.owner;

  // ── files ──
  if (seg[0] === 'intake') {
    const list = files(p).map(advance);
    if (path === '/intake/files' && method === 'POST') {
      const names: string[] = body?.names ?? ['Nouveau fichier.xlsx'];
      const created = names.map((name) => { const [domain, entity, rows] = guess(name); const f: any = { ...buildFile(p, [name, 'received', domain, entity, rows, 0], files(p).length), id: nid('file'), status: 'received', domain: null, target_entity: null, created_at: new Date().toISOString(), uploaded_by_name: owner,
        _started: Date.now(), _final: entity ? 'ready_to_import' : 'needs_review', _domain: domain, _entity: entity, review_reasons: entity ? [] : ['Please confirm what this document is about.'] }; files(p).unshift(f); return f; });
      return { files: created };
    }
    if (path === '/intake/files') {
      const st = q.get('status'), dm = q.get('domain'), s = (q.get('q') ?? '').toLowerCase();
      const hit = list.filter((f) => (!st || f.status === st) && (!dm || f.domain === dm) && (!s || f.original_name.toLowerCase().includes(s)));
      const counts = Object.entries(list.reduce((a: any, f) => ((a[f.status] = (a[f.status] ?? 0) + 1), a), {})).map(([status, n]) => ({ status, n }));
      const off = Number(q.get('offset') ?? 0), lim = Number(q.get('limit') ?? 25);
      return { items: hit.slice(off, off + lim), counts: st ? [{ status: st, n: hit.length }] : counts.map((x) => (dm || s ? { ...x, n: hit.filter((f) => f.status === x.status).length } : x)) };
    }
    const f = list.find((x) => x.id === seg[2]);
    if (!f) return undefined;
    if (seg[3] === 'records') return Array.from({ length: Math.min(f.record_count, 60) }, (_, i) => ({ id: `${f.id}-r${i}`, row_index: i, status: f.status === 'imported' ? 'imported' : i < (f.recordStats.find((x: any) => x.status === 'duplicate')?.n ?? 0) ? 'duplicate' : 'pending',
      normalized: { date: ymd(i % 30), description: (D.items ?? D.custs ?? [])[i % Math.max(1, (D.items ?? D.custs ?? []).length)]?.name ?? `Ligne ${i + 1}`, amount: 400 + ((i * 937) % 9000) }, issues: [] }));
    if (seg[3] === 'import') { f.status = 'imported'; f.datasets = [{ imported_count: f.record_count, duplicate_count: 0 }]; f.recordStats = f.recordStats.map((x: any) => (x.status === 'pending' ? { ...x, status: 'imported' } : x)); return { ok: true }; }
    if (seg[3] === 'reject') { f.status = 'rejected'; f.status_reason = body?.reason ?? 'Not used'; return { ok: true }; }
    if (seg[3] === 'retry') { Object.assign(f, { _started: Date.now(), _final: f.target_entity ? 'ready_to_import' : 'needs_review', _domain: f.domain === 'unknown' ? 'general' : f.domain, _entity: f.target_entity }); return { ok: true }; }
    if (method === 'PATCH') { if (body?.aiUseAllowed !== undefined) f.ai_use_allowed = body.aiUseAllowed; if (body?.sensitive !== undefined) f.sensitive = body.sensitive; if (body?.updateRecordsAllowed !== undefined) f.update_records_allowed = body.updateRecordsAllowed; return f; }
    return f;
  }

  // ── records, history, quality, insights ──
  if (seg[0] === 'data') {
    if (path === '/data/imports/history') return files(p).filter((f) => f.status === 'imported' && f.target_entity).map((f) => ({ id: 'ds-' + f.id, source_type: 'file', file_name: f.original_name, name: f.original_name, source_file_id: f.id, status: f.recordStats.some((x: any) => x.status === 'invalid') ? 'partially_imported' : 'imported',
      imported_count: f.datasets[0]?.imported_count ?? 0, duplicate_count: f.datasets[0]?.duplicate_count ?? 0, error_count: f.recordStats.find((x: any) => x.status === 'invalid')?.n ?? 0, date_from: ymd(60), date_to: ymd(3), imported_at: f.created_at, owner_name: f.uploaded_by_name, ai_use_allowed: f.ai_use_allowed }))
      .concat(conns(p).filter((x) => x.status === 'connected').map((x) => ({ id: 'ds-' + x.id, source_type: 'integration', provider_id: DIRECTORY.find((d) => d.id === x.provider_id)?.name, name: x.external_account, source_file_id: null, status: 'imported', imported_count: x.records_synced, duplicate_count: 0, error_count: 0, date_from: ymd(90), date_to: ymd(0), imported_at: x.last_success_at, owner_name: 'Automatic', ai_use_allowed: true } as any)));
    if (path === '/data/quality/summary') {
      const score = { shop: 78, ecommerce: 84, sme: 71 }[p];
      return { score, counts: { transactions: (D.sales ?? D.orders ?? D.invoices ?? []).length * (p === 'shop' ? 20 : 1), customers: D.custs?.length ?? 0, products: (D.items ?? D.services ?? []).length, expenses: D.expenses?.length ?? 214, suppliers: D.sups?.length ?? 0, documents: files(p).filter((f) => !f.target_entity).length },
        issues: ({ shop: [['sales_no_customer', 'Sales without a customer name (normal for walk-in sales)', 1190, 1250], ['products_no_expiry', 'Products that can expire but have no expiry date', 4, 18], ['expenses_no_receipt', 'Expenses without a receipt or photo', 6, 10]],
          ecommerce: [['orders_no_campaign', 'Orders not linked to a campaign', 46, 160], ['products_no_weight', 'Products without a weight (delivery cost estimates)', 5, 11], ['customers_no_region', 'Customers without a wilaya', 2, 20]],
          sme: [['invoices_no_project', 'Invoices not linked to a project', 22, 40], ['clients_no_sector', 'Clients without a sector', 8, 20], ['contracts_no_renewal', 'Contracts without a renewal date', 2, 8]] } as Record<ProfileId, [string, string, number, number][]>)[p]
          .map(([key, label, count, of]) => ({ key, label, count, of, pct: Math.round((count / of) * 100) })),
        unmatchedBranches: p === 'shop' ? [{ name: 'Kiosque marché', n: 37 }] : [], freshness: { last_transaction: iso(0, 8), last_import: files(p).find((f) => f.status === 'imported')?.created_at, last_sync: conns(p)[0]?.last_success_at } };
    }
    if (path === '/data/insights') return dataInsights(p);
    if (seg[1] && !['imports', 'quality'].includes(seg[1])) {
      const all = records(p, D, seg[1]); const s = (q.get('q') ?? '').toLowerCase();
      const hit = s ? all.filter((r) => JSON.stringify(r).toLowerCase().includes(s)) : all;
      const off = Number(q.get('offset') ?? 0), lim = Number(q.get('limit') ?? 25);
      return { items: hit.slice(off, off + lim), total: hit.length };
    }
    if (method !== 'GET') return { ok: true, counts: { records: 12 } };
  }

  // ── connected platforms ──
  if (seg[0] === 'integrations') {
    if (path === '/integrations/directory') return directory(p);
    if (path === '/integrations/connections' && method === 'POST') {
      const prov = DIRECTORY.find((d) => d.id === body?.providerId)!;
      const list = conns(p); const old = list.findIndex((x) => x.provider_id === prov.id);
      const fresh = { ...makeConn(p, prov, 'connected', body?.account ?? prov.name, 0, null, list.length), records_synced: 0, _new: true };
      if (old >= 0) list.splice(old, 1, fresh); else list.unshift(fresh);
      return { authorizeUrl: `/integrations?result=connected&provider=${prov.id}` };
    }
    if (path === '/integrations/connections') return conns(p);
    const cn = conns(p).find((x) => x.id === seg[2]);
    if (cn && seg[3] === 'sync') { Object.assign(cn, { status: 'connected', last_error: null, last_success_at: new Date().toISOString(), health: 100 }); return { ok: true }; }
    if (cn && seg[3] === 'disconnect') { cn.status = 'revoked'; cn.revoked_at = new Date().toISOString(); return { ok: true }; }
    return undefined;
  }

  if (method !== 'GET') return undefined;

  // ── performance ──
  if (path === '/performance') return { evaluations: EVAL[p].map(([title, kpi, b, a], i) => ({ id: `ev-${i}`, strategy_id: `str-${p}-${i}`, title, kpi_key: kpi, baseline_value: b, actual_value: a, change_pct: Math.round(((a - b) / b) * 1000) / 10, comparable: i === 0, created_at: iso(3 + i * 9), limitations: i ? ['Only 3 weeks measured so far.'] : [] })),
    strategies: EVAL[p].map(([title, kpi, b], i) => ({ id: `str-${p}-${i}`, title, kpi_key: kpi, baseline_value: b, baseline_period_start: ymd(70), baseline_period_end: ymd(40), status: i ? 'in_progress' : 'completed' })) };
  if (path === '/intelligence/kpis') return { observations: KPI_SERIES[p].flatMap(([k, v]) => Array.from({ length: 6 }, (_, i) => ({ id: `${k}-${i}`, kpi_key: k, period_start: ymd((6 - i) * 30), period_end: ymd((5 - i) * 30), value: Math.round(v * (0.86 + i * 0.03) * 100) / 100, is_estimate: i === 5, computed_at: iso((5 - i) * 30) }))) };

  // ── profile ──
  if (path === '/profile') { const x = PROFILE[p]; return { version: 7, updated_at: iso(4), company: { name: c.name, currency: 'DZD', business_models: x.businessModels }, versions: [{ version: 7, at: iso(4), by: owner }, { version: 6, at: iso(30), by: owner }],
    data: { identity: { legalName: c.name, tradingName: c.name, city: x.city, country: 'Algérie', website: x.website, description: x.description }, industry: x.industry, businessModels: x.businessModels, salesChannels: x.salesChannels, existingTools: x.existingTools, productsServices: x.productsServices, targetCustomers: x.targetCustomers, objectives: x.objectives.map((title: string) => ({ title })) } }; }

  // ── admin ──
  if (path === '/branches') return BRANCHES[p].map(([name, address, active], i) => ({ id: `br-${i}`, name, address, active, code: name.slice(0, 3).toUpperCase() }));
  if (path === '/members') return { members: [{ user_id: 'u-' + p, id: 'm-' + p, full_name: owner, email: c.email, role: 'owner', role_name: 'Owner', status: 'active', last_seen_at: minsAgo(2) }, ...TEAM[p].map(([full_name, email, role, role_name, d], i) => ({ user_id: `u-${p}-${i}`, id: `m-${p}-${i}`, full_name, email, role, role_name, status: 'active', last_seen_at: iso(d) }))],
    invitations: p === 'shop' ? [{ id: 'inv-1', email: 'karim.livreur@cornermarket.test', role_name: 'Delivery', created_at: iso(2), expires_at: ymd(-5) }] : [] };
  if (path === '/ai/facts') return FACTS[p].map(([key, value, verified], i) => ({ id: `fact-${i}`, key, value, verified }));
  if (path === '/ai/jobs') return [['ask', 4], ['research_market', 30], ['discover_opportunities', 60 * 20], ['ask', 60 * 26], ['risk_explain', 60 * 50]].map(([task_type, m], i) => ({ id: `job-h${i}`, task_type, status: 'succeeded', actor_name: i === 2 ? null : owner, created_at: minsAgo(m as number) }));
  if (path === '/ai/config') return { provider: { available: true, id: 'mock', model: 'demo' }, fullAccess: false, specialists: [{ id: 'opportunity_analyst', name: 'Opportunity analyst' }, { id: 'risk_analyst', name: 'Risk analyst' }, { id: 'data_steward', name: 'Data organiser' }],
    grants: [{ specialist_id: 'opportunity_analyst', module_id: 'opportunities', levels: ['read', 'prepare'] }, { specialist_id: 'opportunity_analyst', module_id: 'market', levels: ['read'] }, { specialist_id: 'data_steward', module_id: 'data', levels: ['read', 'write'] }],
    modules: AI_MODULES.map((id) => ({ id, name: id, sensitive: id === 'finance', aiLevels: ['read', 'prepare', 'write'] })), research: { available: true } };
  if (path === '/ai/activity') return [];
  if (path.startsWith('/admin/audit') && !path.endsWith('verify')) return AUDIT.map(([actor_type, action, target_type, outcome, m], i) => ({ id: `au-${i}`, created_at: minsAgo(m), actor_type, actor_name: actor_type === 'user' ? (i % 3 ? owner : BY[p][1]) : null, action, target_type, outcome }));
  if (path === '/admin/audit/verify') return { ok: true, checked: 1284, brokenAt: null };
  if (path.startsWith('/admin/jobs')) return { recent: [['intake.extract', 'succeeded', 6], ['integration.sync', 'succeeded', 35], ['risk.evaluate', 'succeeded', 60 * 9], ['integration.sync', p === 'ecommerce' ? 'dead' : 'succeeded', 60 * 24 * 6], ['kpi.compute', 'succeeded', 60 * 12]].map(([type, status, m], i) => ({ id: `jb-${i}`, type, status, attempts: status === 'dead' ? 5 : 1, max_attempts: 5, created_at: minsAgo(m as number), last_error: status === 'dead' ? 'TikTok Ads: access token expired' : null })), counts: {} };
  return undefined;
}

/** "What we learned" cards for Files & Imports: plain-language findings and the next most useful file. */
function dataInsights(p: ProfileId) {
  const coverage: Record<ProfileId, [string, string, number, string][]> = {
    shop: [['sales', 'Sales', 95, '90 days, every day'], ['stock', 'Stock', 80, '18 products, counted 3 days ago'], ['expenses', 'Expenses', 60, 'Rent and wages; small costs missing'], ['suppliers', 'Suppliers', 85, '4 suppliers with prices'], ['customers', 'Customers', 35, '12 regulars named']],
    ecommerce: [['orders', 'Orders', 98, 'Live from Shopify'], ['ads', 'Ad spend', 92, 'Meta live, TikTok needs a new sign-in'], ['delivery', 'Delivery', 75, '1 of 2 couriers connected'], ['products', 'Product costs', 100, 'All 11 products'], ['customers', 'Customers', 90, '20 customers with region']],
    sme: [['invoices', 'Invoices', 85, '40 invoices, S2 2026'], ['projects', 'Projects', 70, '8 projects, costs partly missing'], ['finance', 'Ledger', 90, 'Up to November'], ['contracts', 'Contracts', 55, '8 contracts, 2 without renewal date'], ['team', 'Team', 80, '18 people, 6 departments']],
  };
  const learned: Record<ProfileId, [string, string, string][]> = {
    shop: [['From “Ventes caisse décembre.xlsx”', 'Thursday evening brings 22% of the week’s sales.', '/sales'], ['From “Catalogue produits et prix.xlsx”', '3 products earn less than 15% margin — oil, butter and milk.', '/stock'], ['From “Facture Laiterie BC-4471.pdf”', 'Milk cost went up 4% since October.', '/suppliers']],
    ecommerce: [['From the Shopify connection', 'Orders from Constantine fail 3× more often than elsewhere.', '/delivery'], ['From “Meta Ads — dépenses quotidiennes.csv”', 'One TikTok campaign loses money after delivery costs.', '/marketing'], ['From “Catalogue produits Nova.xlsx”', 'Tapis de yoga sells at a loss after delivery costs.', '/profitability']],
    sme: [['From “Grand livre — novembre.xlsx”', 'Subcontracting grew 12% while revenue grew 8%.', '/invoicing'], ['From “Pipeline commercial CRM.csv”', 'Energy audits are your fastest-growing service: 8 leads in 90 days.', '/crm'], ['From the contract you uploaded', 'Clinique Les Oliviers renews in 38 days — 420,000 DZD/month at stake.', '/crm']],
  };
  const next: Record<ProfileId, [string, string, string][]> = {
    shop: [['Photos of this week’s supplier receipts', 'Keeps price-change alerts accurate.', 'High'], ['A stock count of the cleaning shelf', 'Confirms whether 2 slow products really are still there.', 'Medium'], ['Small daily expenses (bags, transport)', 'Makes the real profit figure complete.', 'Medium']],
    ecommerce: [['EcoLivraison settlement statements', 'Reconciles 36,000 DZD of COD not yet settled.', 'High'], ['TikTok Ads report for December', 'Your TikTok link stopped — this fills the gap.', 'High'], ['Product weights', 'Makes shipping cost per product exact.', 'Low']],
    sme: [['Project cost sheets (Bab Ezzouar annex)', 'Explains why the margin dropped from 34% to 27%.', 'High'], ['Bank statements for December', 'Confirms the cash low point forecast for late January.', 'High'], ['Renewal dates for 2 contracts', 'Adds them to the deadline watch.', 'Medium']],
  };
  return { coverage: coverage[p].map(([key, label, pct, note]) => ({ key, label, pct, note })), learned: learned[p].map(([source, text, link]) => ({ source, text, link })), next: next[p].map(([title, why, priority]) => ({ title, why, priority })), timeSavedHours: { shop: 11, ecommerce: 18, sme: 26 }[p] };
}

// ───────────────────────── AI-written advice (falls back to the fixtures above when the AI is unavailable) ─────────────────────────
const LINKS: Record<ProfileId, string[]> = { shop: ['/sales', '/stock', '/suppliers', '/expenses', '/customers'], ecommerce: ['/orders', '/delivery', '/marketing', '/profitability', '/stock', '/customers'], sme: ['/crm', '/projects', '/invoicing', '/services', '/hr', '/suppliers'] };
const ADVICE = new Map<string, Promise<any>>();
/** Answers /ai/advice/{files|platforms|client/:id}; one AI call per item per session (failures are not cached, so a retry works). */
export function aiAdvice(p: ProfileId, path: string, D: any): Promise<any> | undefined {
  const seg = path.split('/').filter(Boolean);
  if (seg[0] !== 'ai' || seg[1] !== 'advice') return undefined;
  const key = `${p}:${path}:${(() => { try { return JSON.parse(localStorage.getItem('sgi.prefs') ?? '{}').locale ?? 'en'; } catch { return 'en'; } })()}`; // AI text is written in the viewer's language
  if (!ADVICE.has(key)) {
    const run = async () => {
      if (seg[2] === 'files') return AI.filesAdvice(p, files(p).map((f) => ({ name: f.original_name, status: f.status, area: f.domain, rows: f.record_count, added: f.created_at.slice(0, 10) })), dataInsights(p).coverage, LINKS[p]);
      if (seg[2] === 'platforms') { const on = conns(p).filter((c) => c.status !== 'revoked').map((c) => c.provider_id); return AI.platformAdvice(p, DIRECTORY.filter((d) => !on.includes(d.id) && d.authMethod !== 'file_upload').map((d) => ({ id: d.id, name: d.name, unlocks: d.unlocks })), on); }
      if (seg[2] === 'client' && seg[3]) { const ins = clientInsight(p, D, seg[3]); if (!ins) throw new Error('Not found'); return AI.clientAdvice(p, ins); }
      throw new Error('Unknown advice');
    };
    const clean = (x: any) => JSON.parse(JSON.stringify(x).replace(/\s*\(?\b(verified_internal|calculated|ai_estimate)\b\)?/g, ''));
    ADVICE.set(key, run().then(clean).catch((e) => { ADVICE.delete(key); throw e; }));
  }
  return ADVICE.get(key);
}
