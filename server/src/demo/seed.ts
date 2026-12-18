/**
 * Demo seed: three companies on three editions, fed through the real API and intake pipeline
 * (upload → detect → classify → review/import → intelligence → opportunities). Demo data is synthetic
 * and clearly labelled; the command refuses to run in production.
 *   npm run demo:seed
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ExcelJS from 'exceljs';
import { buildApp } from '../app.js';
import { drain } from '../core/queue.js';
import { pool } from '../db/pool.js';

if (process.env.NODE_ENV === 'production') { console.error('Refusing to seed demo data in production'); process.exit(1); }

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const day = (d: Date) => d.toISOString().slice(0, 10);
const END = new Date(Date.UTC(2026, 10, 30));

function retailSales() {
  const items = [['Arabica Beans 1kg', 'ARB-1', 22, 11], ['Grinder Pro', 'GRD-1', 85, 64], ['Ceramic Mug', 'MUG-1', 12, 4], ['Paper Filters', 'FIL-1', 5, 1.5], ['Cold Brew Kit', 'CBK-1', 35, 21], ['Tote Bag', 'TOT-1', 15, 5]] as const;
  const stores = ['Downtown', 'Harbour'];
  const rows = ['Receipt,Date,Store,Customer,Email,Item,SKU,Qty,Unit Price,Unit Cost,Total'];
  let n = 1;
  for (let d = 330; d >= 0; d--) {
    const date = new Date(END.getTime() - d * 86400000);
    const perDay = 3 + Math.floor(rnd() * 4) + (date.getUTCDay() === 6 ? 3 : 0);
    for (let k = 0; k < perDay; k++) {
      const cust = d > 160 && rnd() < 0.3 ? 40 + Math.floor(rnd() * 15) : Math.floor(rnd() * 40);
      const r = `RC${n++}`; const store = pick(stores);
      const basket = [pick([...items])]; if (basket[0][1] === 'ARB-1' && rnd() < 0.6) basket.push(items[3]); if (rnd() < 0.25) basket.push(pick([...items]));
      for (const it of basket) { const q = 1 + Math.floor(rnd() * 2); rows.push(`${r},${day(date)},${store},Customer ${cust},customer${cust}@demo.test,${it[0]},${it[1]},${q},${it[2]},${it[3]},${(q * it[2]).toFixed(2)}`); }
    }
  }
  return rows.join('\n');
}
async function retailExpensesXlsx() {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Expenses');
  ws.addRow(['Date', 'Category', 'Description', 'Vendor', 'Amount', 'Store']);
  for (let m = 0; m < 11; m++) for (const [cat, amt, v] of [['Rent', 2400, 'City Properties'], ['Payroll', 5200, 'Payroll'], ['Utilities', 380, 'PowerCo'], ['Marketing', 450, 'AdAgency'], ['Supplies', 260, 'PackCo']] as const) {
    ws.addRow([new Date(Date.UTC(2026, m, 5)), cat, `${cat} ${m + 1}/2026`, v, Math.round(amt * (0.9 + rnd() * 0.2)), m % 2 ? 'Downtown' : 'Harbour']);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
function servicesInvoices() {
  const clients = [['Northwind Logistics', 0.42], ['Contoso Health', 0.18], ['Fabrikam Retail', 0.12], ['Tailspin Air', 0.08], ['Adatum Legal', 0.06], ['Litware Labs', 0.05], ['Proseware', 0.05], ['Wingtip Toys', 0.04]] as const;
  const services = [['Strategy workshop', 'SVC-WS', 1200, 700], ['Monthly retainer', 'SVC-RT', 3000, 1900], ['Website audit', 'SVC-AU', 900, 450], ['Campaign management', 'SVC-CM', 1800, 1250]] as const;
  const rows = ['Invoice No,Invoice Date,Client Name,Client Email,Service,Code,Hours,Rate,Cost,Amount'];
  let n = 5001;
  for (let m = 0; m < 11; m++) for (const [c, w] of clients) {
    const count = Math.max(0, Math.round(w * 10 * (0.6 + rnd() * 0.8)) - (c === 'Adatum Legal' && m > 4 ? 9 : 0));
    for (let i = 0; i < count; i++) {
      const s = pick([...services]); const h = s[1] === 'SVC-RT' ? 1 : 4 + Math.floor(rnd() * 10); const rate = s[1] === 'SVC-RT' ? s[2] : Math.round(s[2] / 8);
      const date = new Date(Date.UTC(2026, m, 1 + Math.floor(rnd() * 27)));
      rows.push(`INV-${n++},${String(date.getUTCDate()).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/2026,${c},${c.split(' ')[0].toLowerCase()}@client.test,${s[0]},${s[1]},${h},${rate},${Math.round(rate * 0.62)},${h * rate}`);
    }
  }
  return rows.join('\n');
}
function servicesExpenses() {
  const rows = ['Date;Category;Description;Supplier;Amount'];
  for (let m = 0; m < 11; m++) for (const [cat, amt, sup] of [['Salaries', 18000, 'Payroll'], ['Software', 1400, 'SaaS vendors'], ['Office', 2100, 'WorkHub'], ['Travel', 900, 'TravelCo']] as const)
    rows.push(`05/${String(m + 1).padStart(2, '0')}/2026;${cat};${cat} ${m + 1};${sup};${(amt * (0.85 + rnd() * 0.3)).toFixed(2).replace('.', ',')}`);
  return rows.join('\n');
}
function universalSales() {
  const rows = ['order_id,created_at,customer,email,product,sku,quantity,price,cost,total,channel'];
  const prods = [['Handmade Soap', 'SOAP', 8, 3], ['Candle Large', 'CNDL', 24, 9], ['Gift Box', 'GIFT', 45, 38], ['Bath Salt', 'SALT', 12, 4]] as const;
  let n = 1;
  for (let d = 300; d >= 0; d -= 1) {
    const date = new Date(END.getTime() - d * 86400000);
    for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) {
      // Early shoppers 40-59 stop buying after the first months (lapsed segment); candles often sell with gift boxes.
      const c = d > 150 ? Math.floor(rnd() * 60) : Math.floor(rnd() * 40); const p = pick([...prods]); const q = 1 + Math.floor(rnd() * 3); const id = `W${n++}`; const ch = rnd() < 0.7 ? 'online' : 'market stall';
      rows.push(`${id},${date.toISOString()},Shopper ${c},shopper${c}@demo.test,${p[0]},${p[1]},${q},${p[2]},${p[3]},${q * p[2]},${ch}`);
      if (p[1] === 'CNDL' && rnd() < 0.7) rows.push(`${id},${date.toISOString()},Shopper ${c},shopper${c}@demo.test,${prods[2][0]},${prods[2][1]},1,${prods[2][2]},${prods[2][3]},${prods[2][2]},${ch}`);
    }
  }
  return rows.join('\n');
}
const servicesContract = () => 'MASTER SERVICES AGREEMENT\nThis agreement is made between Brightline Consulting (Demo) and Northwind Logistics, hereby agreeing that the Consultant provides retained strategy services.\nTerm: 12 months. Termination clause: 60 days notice. Governing law: France.\n';

const COMPANIES = [
  { edition: 'retail', name: 'Harbour Coffee Roasters (Demo)', currency: 'EUR', files: async () => [{ name: 'pos-sales-2026.csv', data: Buffer.from(retailSales()) }, { name: 'expenses-2026.xlsx', data: await retailExpensesXlsx() }], branches: ['Downtown', 'Harbour'] },
  { edition: 'services', name: 'Brightline Consulting (Demo)', currency: 'EUR', files: async () => [{ name: 'invoices-2026.csv', data: Buffer.from(servicesInvoices()) }, { name: 'depenses.csv', data: Buffer.from(servicesExpenses()) }, { name: 'msa-northwind.txt', data: Buffer.from(servicesContract()) }], branches: [] },
  { edition: 'universal-starter', name: 'Lavender & Co Crafts (Demo)', currency: 'USD', files: async () => [{ name: 'webshop-orders.csv', data: Buffer.from(universalSales()) }], branches: [] },
];

const app = await buildApp();
const req = async (s: { cookie: string; csrf: string } | null, method: string, url: string, body?: unknown, raw?: { payload: Buffer; type: string }) => {
  const r = await app.inject({ method: method as any, url, headers: { ...(s && { cookie: s.cookie, 'x-csrf-token': s.csrf }), 'content-type': raw?.type ?? 'application/json' }, payload: raw?.payload ?? (body === undefined ? undefined : JSON.stringify(body)) });
  if (r.statusCode >= 400) throw new Error(`${method} ${url} → ${r.statusCode} ${r.body.slice(0, 300)}`);
  return { body: r.body ? r.json() : null, headers: r.headers };
};

const accounts: string[] = [];
for (const c of COMPANIES) {
  const email = `demo-${c.edition}@example.test`;
  const password = `demo-${randomBytes(6).toString('hex')}`;
  const reg = await req(null, 'POST', '/api/auth/register', { email, password, fullName: `Demo Owner (${c.edition})`, companyName: c.name, editionId: c.edition, currency: c.currency, timezone: 'Europe/Paris', locale: c.edition === 'services' ? 'fr' : 'en' })
    .catch((e) => { if (String(e).includes('409')) return null; throw e; });
  if (!reg) { console.log(`skip ${c.name}: ${email} already exists`); continue; }
  const s = { cookie: String(reg.headers['set-cookie']).split(';')[0], csrf: reg.body.csrfToken };
  for (const b of c.branches) await req(s, 'POST', '/api/branches', { name: b });
  // Multipart upload of all files in one drop, exactly like the drop zone.
  const files = await c.files();
  const boundary = `----demo${randomBytes(8).toString('hex')}`;
  const parts = files.flatMap((f) => [Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${f.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), f.data, Buffer.from('\r\n')]);
  const up = await req(s, 'POST', '/api/intake/files', undefined, { payload: Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]), type: `multipart/form-data; boundary=${boundary}` });
  await drain(2000);
  for (const f of up.body.files) {
    const d = (await req(s, 'GET', `/api/intake/files/${f.id}`)).body;
    if (['ready_to_import', 'needs_review'].includes(d.status)) await req(s, 'POST', `/api/intake/files/${f.id}/import`, {});
    console.log(`  ${c.name}: ${d.original_name} → ${d.domain}/${d.target_entity ?? d.doc_type} (${d.status}${d.review_reasons?.length ? `: ${d.review_reasons[0]}` : ''})`);
  }
  await drain(5000);
  const opps = (await req(s, 'GET', '/api/opportunities')).body;
  console.log(`  ${c.name}: ${opps.length} opportunities — ${opps.map((o: any) => o.title).join(' | ')}`);
  accounts.push(`- ${c.name} (${c.edition}): ${email} / ${password}`);
}

if (accounts.length) {
  const file = resolve(process.cwd(), '..', 'DEV_ACCOUNTS.local.md');
  writeFileSync(file, `\n## Demo companies (seeded ${new Date().toISOString()})\n${accounts.join('\n')}\n`, { flag: 'a' });
  console.log(`Demo logins appended to ${file}`);
}
await app.close();
await pool.end();
