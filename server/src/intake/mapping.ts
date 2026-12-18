import { sha256 } from '../lib/crypto.js';

/**
 * Canonical schemas, header → field mapping, value normalisation, validation and dedupe keys.
 * mapping version is stored on datasets so imports stay reproducible.
 */
export const MAPPING_VERSION = '1.0';

export type Entity = 'transaction' | 'customer' | 'product' | 'expense' | 'supplier' | 'inventory';
type FieldType = 'string' | 'number' | 'money' | 'date' | 'email' | 'currency';
interface FieldDef { key: string; type: FieldType; required?: boolean; synonyms: string[] }

export const SCHEMAS: Record<Entity, { domain: string; fields: FieldDef[]; signal: string[] }> = {
  transaction: {
    domain: 'sales',
    signal: ['order', 'invoice', 'receipt', 'sale', 'qty', 'quantity', 'total', 'customer'],
    fields: [
      { key: 'occurred_at', type: 'date', required: true, synonyms: ['date', 'order date', 'transaction date', 'invoice date', 'sale date', 'sold at', 'created at', 'created_at', 'date de vente', 'date facture', 'timestamp', 'processed_at'] },
      { key: 'external_ref', type: 'string', synonyms: ['order id', 'order', 'order number', 'order no', 'transaction id', 'invoice id', 'invoice number', 'receipt', 'reference', 'ref', 'numero', 'n° commande', 'name'] },
      { key: 'customer_name', type: 'string', synonyms: ['customer', 'customer name', 'client', 'client name', 'buyer', 'nom client', 'billing name'] },
      { key: 'customer_email', type: 'email', synonyms: ['customer email', 'email', 'e-mail', 'buyer email', 'client email'] },
      { key: 'product_name', type: 'string', synonyms: ['product', 'product name', 'item', 'item name', 'description', 'service', 'article', 'produit', 'lineitem name'] },
      { key: 'sku', type: 'string', synonyms: ['sku', 'product code', 'item code', 'code', 'reference produit', 'lineitem sku', 'barcode'] },
      { key: 'quantity', type: 'number', synonyms: ['quantity', 'qty', 'units', 'quantite', 'quantité', 'lineitem quantity'] },
      { key: 'unit_price', type: 'money', synonyms: ['unit price', 'price', 'prix unitaire', 'rate', 'lineitem price'] },
      { key: 'unit_cost', type: 'money', synonyms: ['unit cost', 'cost', 'cogs', 'cout', 'coût', 'purchase price'] },
      { key: 'amount', type: 'money', required: true, synonyms: ['total', 'amount', 'line total', 'net amount', 'gross amount', 'sales', 'revenue', 'montant', 'total ttc', 'subtotal', 'value'] },
      { key: 'currency', type: 'currency', synonyms: ['currency', 'devise', 'ccy'] },
      { key: 'channel', type: 'string', synonyms: ['channel', 'sales channel', 'source', 'canal', 'platform'] },
      { key: 'branch', type: 'string', synonyms: ['branch', 'store', 'shop', 'location', 'outlet', 'site', 'magasin', 'agence'] },
    ],
  },
  customer: {
    domain: 'customers',
    signal: ['customer', 'client', 'email', 'phone', 'city'],
    fields: [
      { key: 'name', type: 'string', required: true, synonyms: ['name', 'customer', 'customer name', 'client', 'client name', 'full name', 'company', 'nom', 'raison sociale', 'first name'] },
      { key: 'email', type: 'email', synonyms: ['email', 'e-mail', 'mail', 'courriel'] },
      { key: 'phone', type: 'string', synonyms: ['phone', 'telephone', 'téléphone', 'mobile', 'tel'] },
      { key: 'city', type: 'string', synonyms: ['city', 'ville', 'town'] },
      { key: 'country', type: 'string', synonyms: ['country', 'pays'] },
      { key: 'external_ref', type: 'string', synonyms: ['customer id', 'client id', 'id', 'account number', 'code client'] },
    ],
  },
  product: {
    domain: 'products',
    signal: ['sku', 'product', 'price', 'cost', 'category', 'stock'],
    fields: [
      { key: 'name', type: 'string', required: true, synonyms: ['name', 'product', 'product name', 'item', 'title', 'service', 'designation', 'désignation', 'article'] },
      { key: 'sku', type: 'string', synonyms: ['sku', 'code', 'product code', 'item code', 'reference', 'barcode', 'variant sku'] },
      { key: 'category', type: 'string', synonyms: ['category', 'type', 'family', 'categorie', 'catégorie', 'product type', 'group'] },
      { key: 'unit_price', type: 'money', synonyms: ['price', 'unit price', 'selling price', 'retail price', 'prix', 'prix de vente', 'rate', 'variant price'] },
      { key: 'unit_cost', type: 'money', synonyms: ['cost', 'unit cost', 'purchase price', 'cost price', 'cout', 'coût', 'prix d achat', 'cost per item'] },
      { key: 'currency', type: 'currency', synonyms: ['currency', 'devise'] },
    ],
  },
  expense: {
    domain: 'finance',
    signal: ['expense', 'cost', 'vendor', 'supplier', 'category', 'paid'],
    fields: [
      { key: 'occurred_at', type: 'date', required: true, synonyms: ['date', 'expense date', 'paid on', 'payment date', 'date depense', 'bill date'] },
      { key: 'amount', type: 'money', required: true, synonyms: ['amount', 'total', 'cost', 'expense', 'montant', 'debit', 'value', 'paid'] },
      { key: 'category', type: 'string', synonyms: ['category', 'expense category', 'type', 'account', 'nature', 'categorie', 'catégorie'] },
      { key: 'description', type: 'string', synonyms: ['description', 'memo', 'details', 'libelle', 'libellé', 'note'] },
      { key: 'supplier_name', type: 'string', synonyms: ['supplier', 'vendor', 'payee', 'fournisseur', 'merchant'] },
      { key: 'currency', type: 'currency', synonyms: ['currency', 'devise'] },
      { key: 'branch', type: 'string', synonyms: ['branch', 'store', 'location', 'site'] },
    ],
  },
  supplier: {
    domain: 'suppliers',
    signal: ['supplier', 'vendor', 'fournisseur'],
    fields: [
      { key: 'name', type: 'string', required: true, synonyms: ['supplier', 'supplier name', 'vendor', 'vendor name', 'name', 'fournisseur', 'company'] },
      { key: 'email', type: 'email', synonyms: ['email', 'e-mail', 'contact email'] },
      { key: 'phone', type: 'string', synonyms: ['phone', 'telephone', 'tel'] },
      { key: 'country', type: 'string', synonyms: ['country', 'pays'] },
    ],
  },
  inventory: {
    domain: 'operations',
    signal: ['stock', 'inventory', 'on hand', 'available'],
    fields: [
      { key: 'product_name', type: 'string', synonyms: ['product', 'item', 'name', 'product name', 'article'] },
      { key: 'sku', type: 'string', synonyms: ['sku', 'code', 'item code', 'product code'] },
      { key: 'quantity', type: 'number', required: true, synonyms: ['stock', 'quantity on hand', 'on hand', 'qty on hand', 'inventory', 'available', 'stock level', 'quantity', 'qty'] },
      { key: 'as_of', type: 'date', synonyms: ['as of', 'date', 'snapshot date', 'count date'] },
      { key: 'branch', type: 'string', synonyms: ['branch', 'store', 'warehouse', 'location', 'depot'] },
    ],
  },
};

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[_\-./#:]+/g, ' ').replace(/\s+/g, ' ').trim();

export type Mapping = Record<string, string>; // source header -> canonical field key

/** Map headers to one entity's fields; returns mapping and a 0..1 match score. */
export function mapHeaders(entity: Entity, headers: string[], extraSynonyms: Record<string, string[]> = {}): { mapping: Mapping; score: number; missingRequired: string[] } {
  const fields = SCHEMAS[entity].fields;
  const mapping: Mapping = {};
  const used = new Set<string>();
  // Exact synonym matches first, then "contains" matches, never mapping a field twice.
  for (const pass of ['exact', 'contains'] as const) {
    for (const h of headers) {
      if (mapping[h]) continue;
      const nh = norm(h);
      for (const f of fields) {
        if (used.has(f.key)) continue;
        const syn = [...f.synonyms, ...(extraSynonyms[`${entity}.${f.key}`] ?? []), ...(entity === 'transaction' && f.key === 'quantity' ? extraSynonyms['line.quantity'] ?? [] : [])].map(norm);
        const hit = pass === 'exact' ? syn.includes(nh) : syn.some((s) => s.length >= 4 && (nh.includes(s) || (nh.length >= 4 && s.includes(nh))));
        if (hit) { mapping[h] = f.key; used.add(f.key); break; }
      }
    }
  }
  const required = fields.filter((f) => f.required).map((f) => f.key);
  const missingRequired = required.filter((k) => !used.has(k));
  const mappedShare = Object.keys(mapping).length / Math.max(1, headers.length);
  const requiredShare = (required.length - missingRequired.length) / Math.max(1, required.length);
  const fieldShare = used.size / fields.length;
  const score = missingRequired.length ? Math.min(0.45, 0.3 * requiredShare + 0.3 * mappedShare) : 0.45 * requiredShare + 0.3 * mappedShare + 0.25 * Math.min(1, fieldShare * 2);
  return { mapping, score: Math.round(score * 1000) / 1000, missingRequired };
}

// ---------- value normalisation ----------
const CURRENCY_SYMBOLS: Record<string, string> = { '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'DH': 'MAD', 'MAD': 'MAD', 'د.م.': 'MAD', 'CHF': 'CHF', 'USD': 'USD', 'EUR': 'EUR', 'GBP': 'GBP', 'CAD': 'CAD', 'AUD': 'AUD', 'DZD': 'DZD', 'TND': 'TND', 'XOF': 'XOF', 'AED': 'AED', 'SAR': 'SAR' };

export function parseMoney(v: unknown, defaultCurrency: string): { value: number | null; currency: string | null; issue?: string } {
  if (v === null || v === undefined || v === '') return { value: null, currency: null };
  if (typeof v === 'number') return Number.isFinite(v) ? { value: v, currency: null } : { value: null, currency: null, issue: 'not a number' };
  let s = String(v).trim();
  let currency: string | null = null;
  for (const [sym, iso] of Object.entries(CURRENCY_SYMBOLS)) if (s.includes(sym)) { currency = iso; s = s.replace(sym, ''); break; }
  if (s.includes('$')) { currency = ['USD', 'CAD', 'AUD'].includes(defaultCurrency) ? defaultCurrency : 'USD'; s = s.replace('$', ''); }
  const neg = /^\(.*\)$/.test(s.trim()) || /^-/.test(s.trim()) || /-$/.test(s.trim());
  s = s.replace(/[()\s '+-]/g, '');
  if (!/^[\d.,]+$/.test(s)) return { value: null, currency, issue: `unreadable amount "${String(v).slice(0, 40)}"` };
  const lastComma = s.lastIndexOf(','); const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lastComma > -1) s = /,\d{3}$/.test(s) && (s.match(/,/g)!.length > 1 || s.length > 4) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if ((s.match(/\./g)?.length ?? 0) > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? { value: neg ? -n : n, currency } : { value: null, currency, issue: 'not a number' };
}

export type DateOrder = 'dmy' | 'mdy';
/** Decide day/month order for a column: unambiguous values win; otherwise fall back to locale and flag. */
export function inferDateOrder(values: unknown[], locale: string): { order: DateOrder; ambiguous: boolean } {
  let dmy = 0, mdy = 0;
  for (const v of values) {
    const m = typeof v === 'string' ? v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/) : null;
    if (!m) continue;
    if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
  }
  if (dmy && !mdy) return { order: 'dmy', ambiguous: false };
  if (mdy && !dmy) return { order: 'mdy', ambiguous: false };
  const any = values.some((v) => typeof v === 'string' && /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(v.trim()));
  return { order: locale === 'en' ? 'mdy' : 'dmy', ambiguous: any };
}

export function parseDate(v: unknown, order: DateOrder): { value: string | null; issue?: string } {
  if (v === null || v === undefined || v === '') return { value: null };
  if (v instanceof Date) return isNaN(v.getTime()) ? { value: null, issue: 'invalid date' } : { value: v.toISOString() };
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) return { value: new Date(Math.round((v - 25569) * 86400000)).toISOString() }; // Excel serial
    return { value: null, issue: `unreadable date "${v}"` };
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return mk(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), s);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    const [d, mo] = order === 'dmy' ? [+m[1], +m[2]] : [+m[2], +m[1]];
    return mk(y, mo, d, +(m[4] ?? 0), +(m[5] ?? 0), 0, s);
  }
  const t = Date.parse(s);
  return isNaN(t) ? { value: null, issue: `unreadable date "${s.slice(0, 40)}"` } : { value: new Date(t).toISOString() };
}
function mk(y: number, mo: number, d: number, h: number, mi: number, se: number, raw: string) {
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi, se));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1970 || y > 2100) return { value: null, issue: `invalid date "${raw.slice(0, 40)}"` };
  return { value: dt.toISOString() };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown) => (v === null || v === undefined ? null : String(v).trim() || null);

export interface NormalizedRow { normalized: Record<string, unknown>; issues: { field: string; issue: string; severity: 'error' | 'warning' }[]; confidence: number; dedupeKey: string | null }

/** Normalise one source row into the canonical shape, keeping issues instead of guessing. */
export function normalizeRow(entity: Entity, raw: Record<string, unknown>, mapping: Mapping, opts: { currency: string; dateOrder: DateOrder; dateAmbiguous: boolean }): NormalizedRow {
  const fields = SCHEMAS[entity].fields;
  const out: Record<string, unknown> = {};
  const issues: NormalizedRow['issues'] = [];
  const src: Record<string, unknown> = {};
  for (const [h, k] of Object.entries(mapping)) src[k] = raw[h];
  for (const f of fields) {
    const v = src[f.key];
    if (f.type === 'money') {
      const p = parseMoney(v, opts.currency);
      if (p.issue) issues.push({ field: f.key, issue: p.issue, severity: f.required ? 'error' : 'warning' });
      out[f.key] = p.value;
      if (p.currency && !out.currency) out.currency = p.currency;
    } else if (f.type === 'number') {
      const p = parseMoney(v, opts.currency);
      if (p.issue) issues.push({ field: f.key, issue: p.issue, severity: f.required ? 'error' : 'warning' });
      out[f.key] = p.value;
    } else if (f.type === 'date') {
      const p = parseDate(v, opts.dateOrder);
      if (p.issue) issues.push({ field: f.key, issue: p.issue, severity: f.required ? 'error' : 'warning' });
      out[f.key] = p.value;
    } else if (f.type === 'email') {
      const s = clean(v)?.toLowerCase() ?? null;
      if (s && !EMAIL.test(s)) issues.push({ field: f.key, issue: `invalid email "${s.slice(0, 60)}"`, severity: 'warning' });
      out[f.key] = s && EMAIL.test(s) ? s : null;
    } else if (f.type === 'currency') {
      const s = clean(v)?.toUpperCase() ?? null;
      const iso = s ? (CURRENCY_SYMBOLS[s] ?? (/^[A-Z]{3}$/.test(s) ? s : null)) : null;
      if (s && !iso) issues.push({ field: f.key, issue: `unknown currency "${s}"`, severity: 'warning' });
      if (iso) out.currency = iso;
    } else {
      out[f.key] = clean(v)?.slice(0, 500) ?? null;
    }
    if (f.required && (out[f.key] === null || out[f.key] === undefined) && !issues.some((i) => i.field === f.key)) {
      issues.push({ field: f.key, issue: 'required value missing', severity: 'error' });
    }
  }
  if (!out.currency) out.currency = opts.currency;
  if (opts.dateAmbiguous && fields.some((f) => f.type === 'date' && out[f.key])) issues.push({ field: 'occurred_at', issue: 'day/month order is ambiguous; assumed from company locale', severity: 'warning' });
  if (entity === 'transaction') {
    if (out.amount === null && typeof out.unit_price === 'number' && typeof out.quantity === 'number') {
      out.amount = Math.round(out.unit_price * out.quantity * 100) / 100;
      const i = issues.findIndex((x) => x.field === 'amount'); if (i >= 0) issues.splice(i, 1);
      issues.push({ field: 'amount', issue: 'calculated from quantity × unit price', severity: 'warning' });
    }
    if (typeof out.amount === 'number' && typeof out.unit_price === 'number' && typeof out.quantity === 'number' && Math.abs(out.unit_price * out.quantity - out.amount) > Math.max(0.05, Math.abs(out.amount) * 0.02)) {
      issues.push({ field: 'amount', issue: 'amount differs from quantity × unit price (discount, tax or error)', severity: 'warning' });
    }
    if (out.quantity === null) out.quantity = 1;
  }
  if (entity === 'expense' && typeof out.amount === 'number') out.amount = Math.abs(out.amount);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.length - errors;
  const confidence = errors ? 0.2 : Math.max(0.5, 1 - warnings * 0.1);
  return { normalized: out, issues, confidence, dedupeKey: errors ? null : dedupeKey(entity, out) };
}

export function dedupeKey(entity: Entity, r: Record<string, any>): string {
  const n = (s: unknown) => (s ? norm(String(s)) : '');
  switch (entity) {
    case 'transaction': return r.external_ref ? `tx:ref:${n(r.external_ref)}` : `tx:h:${sha256([r.occurred_at, r.amount, n(r.customer_email || r.customer_name), n(r.sku || r.product_name), r.quantity].join('|')).slice(0, 32)}`;
    case 'customer': return r.email ? `cu:email:${r.email}` : r.external_ref ? `cu:ref:${n(r.external_ref)}` : `cu:name:${n(r.name)}|${n(r.phone)}`;
    case 'product': return r.sku ? `pr:sku:${n(r.sku)}` : `pr:name:${n(r.name)}`;
    case 'expense': return `ex:h:${sha256([r.occurred_at, r.amount, n(r.category), n(r.description), n(r.supplier_name)].join('|')).slice(0, 32)}`;
    case 'supplier': return r.email ? `su:email:${r.email}` : `su:name:${n(r.name)}`;
    case 'inventory': return `in:${n(r.sku || r.product_name)}|${String(r.as_of ?? '').slice(0, 10)}|${n(r.branch)}`;
  }
}

export const entityDomain = (e: Entity) => SCHEMAS[e].domain;
export const ENTITIES = Object.keys(SCHEMAS) as Entity[];
