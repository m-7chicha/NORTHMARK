/**
 * Real AI answers (Gemini, through the dev-server proxy) on top of the mock data. Every call carries the same rules:
 * answer only from the business data given, say what is missing, label facts vs estimates, plain words, user's language.
 */
import { COMPANIES, DATA, ymd, type ProfileId } from './personas';

const lang = () => { try { return localStorage.getItem('lang') ?? JSON.parse(localStorage.getItem('sgi.prefs') ?? '{}').locale ?? 'en'; } catch { return 'en'; } };
const LANG_NAME: Record<string, string> = { en: 'English', fr: 'French', ar: 'Modern Standard Arabic (simple words, Algerian context)' };
const WHO: Record<ProfileId, string> = {
  shop: 'a neighbourhood grocery shop owner. He is not technical and may not be highly educated: use very short sentences and everyday words, no jargon, no percentages without the money amount.',
  ecommerce: 'an online store owner selling through social media with cash on delivery. She knows ads and couriers but is not an analyst: short sentences, numbers that matter.',
  sme: 'the director of a services company with departments. He wants a clear, structured view: cash, projects, clients, people.',
};

/** The rules every AI answer follows. */
export function rules(p: ProfileId) {
  const c = COMPANIES[p];
  return [
    `You are the business assistant of "${c.name}" (${c.editionName}, Algeria, currency DZD). You speak to ${c.owner}, ${WHO[p]}`,
    'RULES:',
    '1. Use ONLY the BUSINESS DATA provided. Never invent numbers, customers, products, suppliers, prices or events.',
    '2. If the data does not answer the question, say so plainly and list what is missing.',
    '3. Mark every point: "verified_internal" = read directly in the data, "calculated" = computed from the data (show the simple calculation), "ai_estimate" = your judgement or general knowledge.',
    '4. At most 5 points. Each point is one or two short sentences. Then concrete next steps the owner can do this week.',
    '5. Never recommend actions against employees, never give legal, tax or medical advice; suggest asking a professional instead.',
    '6. Nothing is published, paid or sent automatically: phrase actions as suggestions the owner decides.',
    `7. Write everything in ${LANG_NAME[lang()] ?? 'English'}. Money as "12,500 DZD".`,
  ].join('\n');
}

/** What the AI may read for each persona: a compact copy of the records the pages show. */
function businessData(p: ProfileId): string {
  const D: any = DATA[p];
  const pick = (o: any, keys: string[]) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
  const risks = D.rk.map((r: any) => pick(r, ['title', 'category', 'severity', 'description', 'recommended_action', 'exposure']));
  const out: any = { today: ymd(0), risks };
  if (p === 'shop') {
    const o = D['/shop/overview'](new URLSearchParams('range=month'));
    out.last30days = { sales: o.sales, grossMarginPct: o.grossMargin.pct, expenses: o.expenses, purchases: o.purchases, bestSellers: o.bestSellers.map((b: any) => pick(b, ['name', 'units'])) };
    out.products = D.items.map((i: any) => pick(i, ['name', 'category', 'price', 'cost', 'qty', 'perDay', 'daysCover', 'marginPct', 'supplier', 'flags', 'idleDays']));
    out.suppliers = D.sups.map((s: any) => pick(s, ['name', 'spend_share_pct', 'late_deliveries', 'deliveries_with_date', 'outstanding']));
    out.customers = D.custs.map((c: any) => pick(c, ['name', 'purchases', 'total_spent', 'last_purchase', 'segment']));
    out.priceChanges = D['/stock/price-changes']();
    out.money = pick(D['/money/summary'](), ['revenue', 'expenses', 'position', 'upcoming']);
  } else if (p === 'ecommerce') {
    const o = D['/commerce/overview']();
    out.last30days = pick(o, ['funnel', 'cod', 'sources', 'delivery']);
    out.campaigns = D.camps.map((c: any) => pick(c, ['name', 'platform', 'spend', 'orders', 'delivered', 'deliveredRoas', 'platformRoas', 'contribution', 'contributionPerOrder']));
    out.products = D.items.map((i: any) => pick(i, ['name', 'price', 'cost', 'qty', 'perDay', 'daysCover', 'marginPct', 'flags']));
    out.profitability = pick(D['/commerce/profitability'](), ['waterfall', 'costs', 'contribution', 'netEstimate']);
  } else {
    const o = D['/company/overview']();
    out.company = pick(o, ['money', 'receivables', 'objectives', 'opportunities']);
    out.cashForecast = { lowest: o.cash.lowest, weeks: o.cash.weeks };
    out.projects = D.projects.map((x: any) => pick(x, ['name', 'customer', 'status', 'schedule', 'contract_value', 'actual_cost', 'progressPct', 'plannedMarginPct', 'forecastMarginPct', 'blocker']));
    out.clients = D['/crm/overview']().concentration.customers;
    out.services = D.services.map((s: any) => pick(s, ['name', 'revenue_6m', 'revenue_90d', 'revenue_prev_90d', 'leads_90d', 'margin_pct']));
    out.team = D['/hr/overview']().processes;
  }
  return JSON.stringify(out);
}

async function gemini(body: { system: string; prompt: string; schema?: unknown; search?: boolean }): Promise<{ text: string; sources: { title?: string; url: string }[]; searched: boolean; model: string }> {
  const r = await fetch('/ai-proxy/gemini', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error ?? 'The AI could not answer right now. Try again in a minute.');
  return d;
}
const parse = (text: string) => { const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/); return JSON.parse(m ? m[0] : text); };
const EVIDENCE = { type: 'STRING', enum: ['verified_internal', 'calculated', 'ai_estimate'] };

/** Assistant: a question in plain words → an answer the AnswerView shows. */
export async function ask(p: ProfileId, question: string) {
  const schema = { type: 'OBJECT', properties: {
    headline: { type: 'STRING' }, points: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, evidenceClass: EVIDENCE }, required: ['text', 'evidenceClass'] } },
    nextActions: { type: 'ARRAY', items: { type: 'STRING' } }, missing: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['headline', 'points', 'nextActions', 'missing'] };
  const r = await gemini({ system: rules(p), schema, prompt: `BUSINESS DATA:\n${businessData(p)}\n\nQUESTION FROM THE OWNER:\n${question}` });
  const a = parse(r.text);
  return { ...a, specialists: ['AI assistant'], period: { from: ymd(29), to: ymd(0) }, model: r.model };
}

/** Market research: tries live web search; when the key has no search quota, answers from general knowledge, labelled as such. */
export async function research(p: ProfileId, query: string) {
  const r = await gemini({ system: `${rules(p)}\nFor market questions you may use web search results. If you have no web results, answer from general knowledge and say clearly that it was not checked on the web. Never invent links or exact prices you cannot source.`, search: true,
    prompt: `BUSINESS DATA (for context only):\n${businessData(p).slice(0, 4000)}\n\nMARKET QUESTION:\n${query}\n\nReply as JSON: {"title": short answer headline, "summary": 2-4 short sentences, "limitations": [what is uncertain]}` });
  const a = parse(r.text);
  return {
    id: `f-ai-${Date.now()}`, title: a.title ?? query, summary: friendly(a.summary ?? r.text), severity: 'info', confidence: r.sources.length ? 0.7 : 0.4,
    evidence_class: r.sources.length ? 'external_sourced' : 'ai_estimate', period_start: ymd(0), period_end: ymd(0),
    limitations: [...(a.limitations ?? []), ...(r.sources.length ? [] : [WEB_NOTE[lang()] ?? WEB_NOTE.en])],
    evidence: r.sources.slice(0, 5).map((s) => ({ label: s.title ?? s.url, url: s.url, evidence_class: 'external_sourced', accessed_at: new Date().toISOString() })),
  };
}
/** Evidence tags the model writes inline become plain words for the owner. */
const TAG: Record<string, Record<string, string>> = { verified_internal: { en: 'your records', fr: 'vos données', ar: 'سجلاتك' }, calculated: { en: 'calculated', fr: 'calculé', ar: 'محسوب' }, ai_estimate: { en: 'AI estimate', fr: 'estimation IA', ar: 'تقدير الذكاء الاصطناعي' } };
const friendly = (x: string) => x.replace(/\((verified_internal|calculated|ai_estimate)(:[^)]*)?\)/g, (_m, k: string, rest?: string) => `(${TAG[k][lang()] ?? TAG[k].en}${rest ?? ''})`);
const WEB_NOTE: Record<string, string> = { en: 'Not checked on the web: live search is not available with this AI key.', fr: 'Non vérifié sur le web : la recherche en ligne n’est pas disponible avec cette clé IA.', ar: 'لم يُتحقق منه على الإنترنت: البحث المباشر غير متاح بمفتاح الذكاء الاصطناعي هذا.' };

/** Idea discovery: new opportunities found in the data, in the same shape as the existing ones. */
export async function discover(p: ProfileId, existing: string[]) {
  const schema = { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    title: { type: 'STRING' }, category: { type: 'STRING' }, problem: { type: 'STRING' }, expected_outcome: { type: 'STRING' }, next_action: { type: 'STRING' },
    impact_low: { type: 'NUMBER' }, impact_high: { type: 'NUMBER' }, impact_basis: { type: 'STRING' }, confidence: { type: 'NUMBER' }, effort: { type: 'STRING', enum: ['low', 'medium', 'high'] },
    evidence: { type: 'ARRAY', items: { type: 'OBJECT', properties: { label: { type: 'STRING' }, excerpt: { type: 'STRING' }, evidence_class: EVIDENCE }, required: ['label', 'excerpt', 'evidence_class'] } },
    risks: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['title', 'category', 'problem', 'expected_outcome', 'next_action', 'impact_low', 'impact_high', 'impact_basis', 'confidence', 'effort', 'evidence', 'risks'] } };
  const r = await gemini({ system: rules(p), schema, prompt: `BUSINESS DATA:\n${businessData(p)}\n\nFind 2 or 3 NEW growth opportunities supported by this data (monthly money impact in DZD, confidence between 0 and 1, category in snake_case). Do not repeat these existing ideas: ${existing.join(' | ') || 'none'}.` });
  return parse(r.text) as any[];
}

/** Marketing content (online store): hooks, captions, scripts written from the real product. */
export async function content(p: ProfileId, req: { product: any; kinds: string[]; language: string; platform: string; audience?: string | null; angle?: string | null; variants: number }) {
  const L: Record<string, string> = { fr: 'French', ar: 'Modern Standard Arabic', dz: 'Algerian Darja written in Arabic letters', en: 'English' };
  const schema = { type: 'ARRAY', items: { type: 'OBJECT', properties: { kind: { type: 'STRING' }, title: { type: 'STRING' }, text: { type: 'STRING' }, steps: { type: 'ARRAY', items: { type: 'STRING' } }, cta: { type: 'STRING' }, objective: { type: 'STRING' } }, required: ['kind', 'title', 'text', 'objective'] } };
  const r = await gemini({ system: `${rules(p)}\nYou also write marketing drafts. Use only facts about the product given (name, price). No false claims, no fake reviews, no medical claims. Payment on delivery is available.`, schema,
    prompt: `PRODUCT: ${JSON.stringify(req.product)}\nPLATFORM: ${req.platform}\nAUDIENCE: ${req.audience || 'not specified'}\nANGLE: ${req.angle || 'not specified'}\nWrite ${req.variants} version(s) of each of these kinds: ${req.kinds.join(', ')}. Write the drafts in ${L[req.language] ?? 'French'}; write "objective" in ${LANG_NAME[lang()] ?? 'English'}. For video scripts give 3-5 timed steps.` });
  return parse(r.text) as any[];
}

// ───────────────────────── Advice written by the AI for the client window, files and platforms ─────────────────────────
const PLAIN = '\nThese texts are shown as-is to the owner: plain sentences only, never add evidence labels such as verified_internal, calculated or ai_estimate.';
const S = (props: Record<string, unknown>, required = Object.keys(props)) => ({ type: 'OBJECT', properties: props, required });
const STR = { type: 'STRING' };

/** Client window: the best next step, a one-line summary, and what to learn from each similar client. */
export async function clientAdvice(p: ProfileId, ins: any) {
  const schema = S({ summary: STR, next: S({ title: STR, why: STR }), lessons: { type: 'ARRAY', items: S({ id: STR, lesson: STR }) } });
  const facts = { client: { name: ins.client.name, city: ins.client.city, segment: ins.client.segment, sector: ins.client.sector, purchases: ins.client.purchases, total_spent: ins.client.total_spent, last_purchase: ins.client.last_purchase },
    metrics: ins.relation.metrics, ties: ins.relation.ties, health: ins.relation.health, history: ins.relation.timeline, similar: ins.similar.map((s: any) => ({ id: s.id, name: s.name, match: s.score, shared: s.reasons, differs: s.differs, segment: s.segment, purchases: s.purchases, total_spent: s.total_spent })) };
  const r = await gemini({ system: rules(p) + PLAIN, schema, prompt: `CLIENT FILE:\n${JSON.stringify(facts)}\n\nWrite for the owner: "summary" = 1–2 short sentences on what this client means to the business. "next" = the single most useful action this week (title max 8 words, why max 2 short sentences, based only on the file). "lessons" = for EACH similar client (use its id), one short sentence on what the owner can learn or reuse from the comparison. Never judge the person; talk about behaviour and money.` });
  return parse(r.text) as { summary: string; next: { title: string; why: string }; lessons: { id: string; lesson: string }[] };
}

/** Files & Imports: what the files taught us, and which file to add next. Links are limited to the persona's pages. */
export async function filesAdvice(p: ProfileId, files: any[], coverage: any[], links: string[]) {
  const schema = S({ learned: { type: 'ARRAY', items: S({ source: STR, text: STR, link: { type: 'STRING', enum: links } }) }, next: { type: 'ARRAY', items: S({ title: STR, why: STR, priority: { type: 'STRING', enum: ['High', 'Medium', 'Low'] } }) } });
  const r = await gemini({ system: rules(p) + PLAIN, schema, prompt: `BUSINESS DATA:\n${businessData(p).slice(0, 9000)}\n\nFILES ADDED:\n${JSON.stringify(files)}\n\nCOVERAGE BY AREA (%):\n${JSON.stringify(coverage)}\n\n"learned" = 3 concrete things found in this data, each tied to the file or connection it most likely came from ("source" = the file or connection name in quotes, introduced in the owner's language, e.g. From “file” / D’après « file » / من «file»), one short sentence with a number, and the most relevant page link. "next" = 3 NEW files or records to add (not files already in the list above, never rejected or personal files) that would most improve the figures, ranked, each with a one-sentence reason tied to a gap above.` });
  return parse(r.text) as { learned: { source: string; text: string; link: string }[]; next: { title: string; why: string; priority: string }[] };
}

/** Connected Platforms: which not-yet-connected platforms to recommend, and why, from the business's own figures. */
export async function platformAdvice(p: ProfileId, available: { id: string; name: string; unlocks: string[] }[], connected: string[]) {
  const schema = { type: 'ARRAY', items: S({ id: { type: 'STRING', enum: available.map((a) => a.id) }, reason: STR }) };
  const r = await gemini({ system: rules(p) + PLAIN, schema, prompt: `BUSINESS DATA:\n${businessData(p).slice(0, 8000)}\n\nALREADY CONNECTED: ${connected.join(', ') || 'none'}\nPLATFORMS AVAILABLE:\n${JSON.stringify(available)}\n\nPick the 4 platforms that would help this business most. For each, one short sentence (max 25 words) explaining the benefit with a number from the business data when possible. Only platforms that fit this kind of business.` });
  return parse(r.text) as { id: string; reason: string }[];
}
