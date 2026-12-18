import { ENTITIES, entityDomain, mapHeaders, SCHEMAS, type Entity, type Mapping } from './mapping.js';
import type { Extraction } from './parsers.js';

export const DOMAINS = ['finance', 'sales', 'customers', 'products', 'suppliers', 'hr', 'legal', 'operations', 'marketing', 'general', 'unknown'] as const;
export type Domain = (typeof DOMAINS)[number];

export interface Classification {
  domain: Domain;
  docType: string;
  targetEntity: Entity | null;
  tableIndex: number | null;
  mapping: Mapping | null;
  confidence: number;
  sensitive: boolean;
  classifier: string;
  rationale: string[];
  missingRequired: string[];
}

// Keyword evidence per domain/doc type (EN/FR/AR). Scores are transparent and reported as rationale.
const DOC_RULES: { domain: Domain; docType: string; sensitive?: boolean; words: RegExp[] }[] = [
  { domain: 'finance', docType: 'invoice', words: [/\binvoice\b/i, /\bfacture\b/i, /فاتورة/, /\bbill to\b/i, /\bamount due\b/i, /\bvat\b|\btva\b/i, /\bsubtotal\b/i] },
  { domain: 'finance', docType: 'bank_statement', sensitive: true, words: [/\bbank statement\b/i, /\brelevé\b/i, /\biban\b/i, /\bopening balance\b/i, /\bclosing balance\b/i, /\bswift|bic\b/i] },
  { domain: 'finance', docType: 'financial_report', sensitive: true, words: [/\bbalance sheet\b/i, /\bprofit (and|&) loss\b/i, /\bincome statement\b/i, /\bcash flow\b/i, /\bbilan\b/i, /\bcompte de résultat\b/i] },
  { domain: 'finance', docType: 'receipt', words: [/\breceipt\b/i, /\breçu\b/i, /\bpaid\b/i, /\bchange due\b/i, /\bcashier\b/i] },
  { domain: 'legal', docType: 'contract', sensitive: true, words: [/\bagreement\b/i, /\bcontract\b/i, /\bcontrat\b/i, /عقد/, /\bhereby\b/i, /\bgoverning law\b/i, /\bparties\b/i, /\btermination\b/i, /\bclause\b/i, /\bwhereas\b/i, /\bindemnif/i] },
  { domain: 'hr', docType: 'payslip', sensitive: true, words: [/\bpayslip\b/i, /\bpay slip\b/i, /\bbulletin de paie\b/i, /\bgross salary\b/i, /\bnet pay\b/i, /\bsalaire\b/i, /\bsocial security\b/i] },
  { domain: 'hr', docType: 'employee_record', sensitive: true, words: [/\bemployee\b/i, /\bemployment\b/i, /\bcurriculum vitae\b/i, /\bresume\b/i, /\bannual leave\b/i, /\bperformance review\b/i, /\bjob description\b/i, /\bsalary\b/i] },
  { domain: 'suppliers', docType: 'purchase_order', words: [/\bpurchase order\b/i, /\bbon de commande\b/i, /\bsupplier\b/i, /\bvendor\b/i, /\bfournisseur\b/i, /\bquotation\b/i, /\bdevis\b/i] },
  { domain: 'sales', docType: 'sales_report', words: [/\bsales report\b/i, /\brevenue\b/i, /\bunits sold\b/i, /\bchiffre d'affaires\b/i, /\bsales\b/i, /\bpipeline\b/i] },
  { domain: 'marketing', docType: 'marketing_material', words: [/\bcampaign\b/i, /\baudience\b/i, /\bbrand\b/i, /\bengagement\b/i, /\bclick[- ]through\b/i, /\bimpressions\b/i, /\bsocial media\b/i] },
  { domain: 'operations', docType: 'procedure', words: [/\bprocedure\b/i, /\bstandard operating\b/i, /\bsop\b/, /\bdelivery\b/i, /\bshipment\b/i, /\bwarehouse\b/i, /\binventory\b/i, /\blogistics\b/i] },
  { domain: 'customers', docType: 'customer_feedback', words: [/\bcustomer feedback\b/i, /\breview\b/i, /\bcomplaint\b/i, /\bsatisfaction\b/i, /\bnps\b/i] },
];

const SENSITIVE_PATTERNS: [RegExp, string][] = [
  [/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/, 'possible IBAN'],
  [/\b\d{3}-\d{2}-\d{4}\b/, 'possible national ID number'],
  [/\b(?:\d[ -]?){13,19}\b/, 'possible card number'],
  [/\b(salary|salaire|payroll|passport|date of birth|medical)\b/i, 'personal/HR terms'],
];

const INJECTION = /(ignore (all |any )?(previous|prior|above) (instructions|prompts)|disregard (the )?(system|previous)|you are now|system prompt|act as (an? )?(admin|developer)|grant (me|yourself) (access|permission))/i;

export function detectSensitive(text: string): string[] {
  return SENSITIVE_PATTERNS.filter(([re]) => re.test(text)).map(([, l]) => l);
}
export const detectInjection = (text: string) => INJECTION.test(text);

/** Rule-based classifier. Deterministic, explainable; the AI File Analyst may refine it when permitted. */
export function classifyExtraction(ex: Extraction, opts: { synonyms?: Record<string, string[]>; name: string }): Classification {
  const rationale: string[] = [];
  // Structured data: pick the best (table, entity) pair by header mapping score.
  type Cand = { ti: number; entity: Entity; mapping: Mapping; score: number; missing: string[] };
  const cands: Cand[] = [];
  ex.tables.forEach((t, ti) => {
    for (const e of ENTITIES) {
      const m = mapHeaders(e, t.headers, opts.synonyms);
      // Signal words in headers or filename (e.g. "supplier", "invoice") are real evidence for an entity.
      const sig = SCHEMAS[e].signal.filter((s) => (t.headers.join(' ') + ' ' + opts.name).toLowerCase().includes(s)).length * 0.04;
      cands.push({ ti, entity: e, mapping: m.mapping, score: Math.min(1, m.score + sig), missing: m.missingRequired });
    }
  });
  cands.sort((x, y) => y.score - x.score);
  const b: Cand | null = cands[0] ?? null;
  // Ambiguity: a different entity scoring almost as well means the headers alone cannot decide.
  const mapped = (c: Cand) => Object.keys(c.mapping).length;
  const rival = b ? cands.find((c) => c.entity !== b.entity && c.ti === b.ti && !c.missing.length && b.score - c.score < 0.08 && mapped(c) >= mapped(b) * 0.8) : undefined;
  if (b && rival) { b.score = Math.min(b.score, 0.6); rationale.push(`Ambiguous: also matches ${rival.entity} records (score ${rival.score.toFixed(2)}); please confirm the record type`); }
  const text = (ex.text || '').slice(0, 200_000);
  const sensitiveHits = detectSensitive(text + ' ' + ex.tables.map((t) => t.headers.join(' ')).join(' '));

  if (b && b.score >= 0.3) {
    const t = ex.tables[b.ti];
    rationale.push(`Table "${t.name}" (${t.rows.length} rows) best matches ${b.entity} records (header match score ${b.score.toFixed(2)})`);
    rationale.push(`Mapped columns: ${Object.entries(b.mapping).map(([h, k]) => `${h}→${k}`).join(', ') || 'none'}`);
    if (b.missing.length) rationale.push(`Missing required fields: ${b.missing.join(', ')}`);
    const domain = entityDomain(b.entity) as Domain;
    const sensitive = domain === 'finance' || sensitiveHits.length > 0;
    if (sensitiveHits.length) rationale.push(`Sensitive markers: ${sensitiveHits.join(', ')}`);
    return { domain, docType: `${b.entity}_records`, targetEntity: b.missing.length ? null : b.entity, tableIndex: b.ti, mapping: b.mapping, confidence: Math.min(0.98, b.score), sensitive, classifier: 'rules@1', rationale, missingRequired: b.missing };
  }

  // Unstructured document: keyword scoring.
  const scored = DOC_RULES.map((r) => ({ r, hits: r.words.filter((w) => w.test(text) || w.test(opts.name)).length })).sort((a, b) => b.hits - a.hits);
  const top = scored[0];
  if (!text.trim() && !ex.tables.length) {
    return { domain: 'unknown', docType: 'empty', targetEntity: null, tableIndex: null, mapping: null, confidence: 0, sensitive: false, classifier: 'rules@1', rationale: ['No extractable text or tables'], missingRequired: [] };
  }
  if (!top || top.hits === 0) {
    rationale.push('No domain-specific evidence found; filed as a general document');
    return { domain: 'general', docType: 'document', targetEntity: null, tableIndex: null, mapping: null, confidence: 0.4, sensitive: sensitiveHits.length > 0, classifier: 'rules@1', rationale, missingRequired: [] };
  }
  const second = scored[1]?.hits ?? 0;
  const confidence = Math.min(0.95, 0.35 + top.hits * 0.12 - (second === top.hits && scored[1].r.domain !== top.r.domain ? 0.2 : 0));
  rationale.push(`${top.hits} ${top.r.docType} indicators found (${top.r.domain})`);
  if (second) rationale.push(`Runner-up: ${scored[1].r.docType} with ${second} indicators`);
  if (sensitiveHits.length) rationale.push(`Sensitive markers: ${sensitiveHits.join(', ')}`);
  return {
    domain: top.r.domain, docType: top.r.docType, targetEntity: null, tableIndex: null, mapping: null,
    confidence: Math.round(confidence * 1000) / 1000,
    sensitive: !!top.r.sensitive || ['finance', 'hr', 'legal'].includes(top.r.domain) || sensitiveHits.length > 0,
    classifier: 'rules@1', rationale, missingRequired: [],
  };
}

/** Candidate entities from free text: dates, amounts, currencies, emails, phones, parties. */
export function extractEntities(text: string) {
  const t = text.slice(0, 500_000);
  const uniq = <T,>(a: T[], n = 50) => [...new Set(a)].slice(0, n);
  return {
    dates: uniq([...t.matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)[a-zé]*\.? \d{4})\b/gi)].map((m) => m[1])),
    amounts: uniq([...t.matchAll(/(?:(€|\$|£|MAD|EUR|USD|GBP|DH)\s?(\d[\d\s,.]*\d|\d)|(\d[\d\s,.]*\d|\d)\s?(€|\$|£|MAD|EUR|USD|GBP|DH)\b)/g)].map((m) => ({ raw: m[0].trim(), currency: m[1] || m[4] }))),
    emails: uniq([...t.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/g)].map((m) => m[0].toLowerCase())),
    phones: uniq([...t.matchAll(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g)].map((m) => m[0].trim()).filter((p) => p.replace(/\D/g, '').length >= 9), 20),
    parties: uniq([...t.matchAll(/\b(?:between|by and between|entre)\s+([A-Z][\w&.,' -]{2,80}?)\s+(?:and|et)\s+([A-Z][\w&.,' -]{2,80}?)[,.(]/g)].flatMap((m) => [m[1].trim(), m[2].trim()]), 10),
    totals: uniq([...t.matchAll(/\b(?:total|amount due|total due|montant total|net à payer)\s*:?\s*([€$£]?\s?\d[\d\s,.]*\d)/gi)].map((m) => m[1].trim()), 10),
  };
}
