/**
 * Client insight: who the client is, what they mean to this business (shop, e-commerce or SME),
 * and a similarity graph of comparable clients with the shared traits that explain the link.
 * Similarity is a weighted overlap of traits derived from each client's (synthetic) history.
 */
import { iso, type ProfileId } from './personas';
import { UI } from '../translations';

/** The window's sentences are written in the viewer's language (names and numbers stay as they are). */
const lng = (): 'en' | 'fr' | 'ar' => { try { const l = JSON.parse(localStorage.getItem('sgi.prefs') ?? '{}').locale; return l === 'fr' || l === 'ar' ? l : 'en'; } catch { return 'en'; } };
const L = (en: string, fr: string, ar: string) => ({ en, fr, ar })[lng()];
const tw = (s: string) => (lng() === 'en' ? s : UI[s]?.[lng() === 'fr' ? 0 : 1] ?? s);

const h = (s: string) => { let x = 2166136261; for (const ch of s) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return Math.abs(x); };
const pickBy = <T,>(key: string, a: T[]) => a[h(key) % a.length];
type Trait = { key: string; label: string; group: string; weight: number };
const T = (group: string, label: string, weight = 1): Trait => ({ key: `${group}:${label}`, label, group, weight });

const SECTOR: [RegExp, string][] = [[/hôtel|hotel/i, 'Hospitality'], [/clinique|cabinet|pharma|laboratoire/i, 'Health'], [/école|lycée/i, 'Education'], [/usine|cimenterie|imprimerie|entrepôt/i, 'Industry'], [/banque|agence|bureau/i, 'Offices & finance'], [/centre commercial|supérette|restaurant|salle|résidence/i, 'Retail & leisure']];
const sectorOf = (name: string) => SECTOR.find(([r]) => r.test(name))?.[1] ?? 'Other';

function traits(p: ProfileId, c: any, D: any): Trait[] {
  const k = c.id;
  const spend = c.avg_purchase ?? 0;
  if (p === 'shop') return [
    T('Pattern', c.segment === 'loyal' ? 'Loyal (4+ visits)' : c.segment === 'returning' ? 'Returning' : 'Occasional', 1.4),
    T('Basket', spend > 2500 ? 'Big basket (2,500+ DZD)' : spend > 1000 ? 'Medium basket' : 'Small basket', 1.2),
    T('Favourite aisle', pickBy(k + 'a', ['Dairy', 'Drinks', 'Groceries', 'Snacks']), 1.3),
    T('Visit time', pickBy(k + 't', ['Morning (7–10h)', 'Evening (18–22h)', 'Evening (18–22h)']), 1),
    T('Lives', pickBy(k + 'l', ['Cité 1200 logements', 'Rue principale', 'Lotissement Les Pins']), 0.8),
    ...(h(k + 'c') % 4 === 0 ? [T('Payment', 'Buys on credit (carnet)', 1.5)] : [T('Payment', 'Pays cash', 0.5)]),
  ];
  if (p === 'ecommerce') {
    const orders = (D.orders ?? []).filter((o: any) => o.customer_id === k);
    const failed = orders.filter((o: any) => ['returned', 'cancelled'].includes(o.status)).length;
    return [
      T('Region', c.region, 1.2),
      T('Pattern', c.segment === 'loyal' ? 'Repeat buyer (4+)' : c.segment === 'returning' ? 'Returning (2–3)' : 'First-time / single order', 1.3),
      T('Came from', pickBy(k + 'src', ['Meta ads', 'Meta ads', 'TikTok ads', 'Instagram (organic)']), 1.2),
      T('Likes', pickBy(k + 'cat', ['Beauty', 'Audio & tech', 'Home', 'Accessories']), 1.4),
      T('Delivery', failed >= 2 ? 'Often refuses delivery' : failed === 1 ? 'One failed delivery' : 'Always accepts delivery', failed >= 2 ? 1.6 : 1),
      T('Pays', pickBy(k + 'pay', ['Cash on delivery', 'Cash on delivery', 'Cash on delivery', 'Card']), 0.6),
    ];
  }
  const late = h(k + 'late') % 3 === 0;
  return [
    T('Sector', sectorOf(c.name), 1.6),
    T('City', c.city, 0.8),
    T('Buys', pickBy(k + 'svc', ['HVAC maintenance', 'Installation projects', 'Energy audits', 'Generator maintenance', 'Facility management']), 1.4),
    T('Relationship', (c.purchases ?? 0) >= 8 ? 'Recurring contract' : (c.purchases ?? 0) >= 4 ? 'Repeat projects' : 'One-off project', 1.2),
    T('Pays', late ? 'Pays late (30+ days)' : 'Pays on time', 1.3),
    T('Size', (c.total_spent ?? 0) > 4_000_000 ? 'Large account (4M+ DZD)' : (c.total_spent ?? 0) > 1_500_000 ? 'Mid account' : 'Small account', 1),
  ];
}

function similarity(a: Trait[], b: Trait[]) {
  const bk = new Set(b.map((t) => t.key));
  const shared = a.filter((t) => bk.has(t.key));
  const total = [...a, ...b.filter((t) => !a.some((x) => x.key === t.key))].reduce((s, t) => s + t.weight, 0);
  return { score: Math.round((shared.reduce((s, t) => s + t.weight, 0) / total) * 100) / 100, shared };
}

export function clientInsight(p: ProfileId, D: any, id: string) {
  // Online customers: pattern and place come from their orders, so the window never contradicts the order history.
  const all: any[] = (D.custs ?? []).map((x: any) => {
    if (p !== 'ecommerce') return x;
    const os = (D.orders ?? []).filter((o: any) => o.customer_id === x.id);
    const n = os.length, spent = os.filter((o: any) => o.status === 'delivered').reduce((a: number, o: any) => a + o.total, 0);
    return { ...x, city: x.region, purchases: n, total_spent: spent, avg_purchase: n ? Math.round(spent / Math.max(1, os.filter((o: any) => o.status === 'delivered').length)) : null, segment: n >= 4 ? 'loyal' : n >= 2 ? 'returning' : n === 1 ? 'one_time' : 'no_purchases' };
  });
  const c = all.find((x) => x.id === id);
  if (!c) return null;
  const tr = new Map(all.map((x) => [x.id, traits(p, x, D)]));
  const mine = tr.get(id)!;
  const ranked = all.filter((x) => x.id !== id).map((x) => ({ x, ...similarity(mine, tr.get(x.id)!) })).sort((a, b) => b.score - a.score).slice(0, 7);

  // Graph: the client, similar clients, and the shared traits that explain each link.
  const nodes: any[] = [{ id: c.id, label: c.name, type: 'self', group: null }];
  const edges: any[] = [];
  const traitIds = new Set<string>();
  for (const r of ranked) {
    nodes.push({ id: r.x.id, label: r.x.name, type: 'client', score: r.score, segment: r.x.segment });
    edges.push({ source: c.id, target: r.x.id, weight: r.score, kind: 'similar' });
    for (const t of r.shared) {
      if (!traitIds.has(t.key)) { traitIds.add(t.key); nodes.push({ id: t.key, label: t.label, type: 'trait', group: t.group }); edges.push({ source: c.id, target: t.key, weight: 0.3, kind: 'trait' }); }
      edges.push({ source: r.x.id, target: t.key, weight: 0.2, kind: 'trait' });
    }
  }
  // Links between similar clients themselves (makes clusters visible).
  for (let i = 0; i < ranked.length; i++) for (let j = i + 1; j < ranked.length; j++) {
    const s = similarity(tr.get(ranked[i].x.id)!, tr.get(ranked[j].x.id)!).score;
    if (s >= 0.45) edges.push({ source: ranked[i].x.id, target: ranked[j].x.id, weight: s, kind: 'peer' });
  }

  const similar = ranked.map((r) => ({ id: r.x.id, name: r.x.name, score: r.score, segment: r.x.segment, total_spent: r.x.total_spent, purchases: r.x.purchases, last_purchase: r.x.last_purchase, city: r.x.city,
    reasons: r.shared.map((t) => `${t.group}: ${t.label}`), differs: tr.get(r.x.id)!.filter((t) => !r.shared.some((s) => s.key === t.key)).slice(0, 2).map((t) => `${t.group}: ${t.label}`),
    lesson: lessonFor(p, r.x, r.shared) }));

  return { profile: p, client: { ...c, sector: p === 'sme' ? sectorOf(c.name) : null }, traits: mine, relation: relation(p, c, D, mine), graph: { nodes, edges }, similar };
}

function lessonFor(p: ProfileId, x: any, shared: Trait[]) {
  const g = new Set(shared.map((t) => t.group));
  if (p === 'shop') return x.segment === 'loyal' ? L(`${x.name} became a regular with the same habits — what worked for them can work here.`, `${x.name} est devenu(e) un(e) habitué(e) avec les mêmes habitudes — ce qui a marché peut marcher ici.`, `أصبح ${x.name} زبونًا دائمًا بنفس العادات — ما نجح معه قد ينجح هنا.`) : g.has('Favourite aisle') ? L('Same favourite aisle: a bundle offer would reach both.', 'Même rayon préféré : une offre groupée toucherait les deux.', 'نفس الرف المفضل: عرض مجمّع يصل إلى الاثنين.') : L('Similar habits; worth the same treatment.', 'Habitudes proches ; à traiter de la même façon.', 'عادات متشابهة؛ تستحق نفس المعاملة.');
  if (p === 'ecommerce') return shared.some((t) => t.label === 'Often refuses delivery') ? L('Also refuses deliveries — confirm by phone before shipping.', 'Refuse aussi des livraisons — confirmez par téléphone avant d’expédier.', 'يرفض الاستلام أيضًا — أكّد بالهاتف قبل الشحن.') : x.segment === 'loyal' ? L(`${x.name} reordered ${x.purchases} times; a follow-up offer brought them back.`, `${x.name} a recommandé ${x.purchases} fois ; une offre de relance l’a fait revenir.`, `أعاد ${x.name} الطلب ${x.purchases} مرات؛ عرض متابعة أعاده.`) : L('Same audience — a lookalike ad can target both.', 'Même audience — une publicité similaire peut cibler les deux.', 'نفس الجمهور — إعلان مشابه يمكنه استهداف الاثنين.');
  return shared.some((t) => t.label.startsWith('Pays late')) ? L('Same late-payment habit: invoice earlier and follow up at day 25.', 'Même habitude de retard : facturez plus tôt et relancez au 25e jour.', 'نفس عادة التأخر في الدفع: أصدر الفاتورة مبكرًا وتابع في اليوم 25.') : g.has('Sector') ? L(`Same sector: a reference from ${x.name} can help win or keep this client.`, `Même secteur : une référence de ${x.name} peut aider à gagner ou garder ce client.`, `نفس القطاع: توصية من ${x.name} قد تساعد في كسب هذا العميل أو الحفاظ عليه.`) : L('Comparable account; same service package fits.', 'Compte comparable ; la même offre de service convient.', 'حساب مشابه؛ نفس باقة الخدمات تناسبه.');
}

function relation(p: ProfileId, c: any, D: any, tr: Trait[]) {
  const trait = (g: string) => tr.find((t) => t.group === g)?.label ?? '—';
  const items: any[] = D.items ?? [];
  const daysSince = c.last_purchase ? Math.max(0, Math.round((Date.now() - new Date(c.last_purchase).getTime()) / 86400000)) : null;
  if (p === 'shop') {
    const fav = items.filter((i) => (trait('Favourite aisle') === 'Dairy' ? /Lait|Yaourt|Fromage|Beurre/ : trait('Favourite aisle') === 'Drinks' ? /Eau|Boisson|Jus/ : trait('Favourite aisle') === 'Snacks' ? /Chips|Biscuits/ : /Semoule|Sucre|Café|Pâtes|Huile/).test(i.name)).slice(0, 4);
    const credit = trait('Payment').includes('credit') ? 3200 + (h(c.id) % 5) * 600 : 0;
    const score = Math.min(96, 40 + (c.purchases ?? 0) * 6 - (daysSince && daysSince > 30 ? 20 : 0) - (credit > 4000 ? 8 : 0));
    return {
      headline: c.segment === 'loyal' ? 'A regular of your shop' : c.segment === 'returning' ? 'Comes back from time to time' : 'Occasional visitor',
      summary: L(`${c.name} visited ${c.purchases} times and spent ${fmtN(c.total_spent)} DZD. Average basket ${fmtN(c.avg_purchase ?? 0)} DZD against 420 DZD for an average walk-in sale.`, `${c.name} est venu(e) ${c.purchases} fois et a dépensé ${fmtN(c.total_spent)} DZD. Panier moyen ${fmtN(c.avg_purchase ?? 0)} DZD contre 420 DZD pour une vente de passage.`, `زار ${c.name} المحل ${c.purchases} مرات وأنفق ${fmtN(c.total_spent)} دج. متوسط السلة ${fmtN(c.avg_purchase ?? 0)} دج مقابل 420 دج لزبون عابر.`),
      metrics: [['Visits', String(c.purchases)], ['Total spent', `${fmtN(c.total_spent)} DZD`], ['Average basket', `${fmtN(c.avg_purchase ?? 0)} DZD`, (c.avg_purchase ?? 0) > 420 ? 'success' : undefined], ['Owes you (carnet)', credit ? `${fmtN(credit)} DZD` : 'Nothing', credit > 4000 ? 'warning' : undefined]],
      ties: [['Favourite aisle', trait('Favourite aisle')], ['Usually comes', trait('Visit time')], ['Lives', trait('Lives')], ['Pays', trait('Payment')]],
      products: fav.map((i, k) => ({ name: i.name, share: [38, 26, 18, 12][k] })),
      health: { score, label: score >= 70 ? 'Strong' : score >= 45 ? 'Steady' : 'Slipping', drivers: [daysSince !== null && daysSince > 30 ? L(`Not seen for ${daysSince} days`, `Pas vu(e) depuis ${daysSince} jours`, `لم يأتِ منذ ${daysSince} يومًا`) : 'Seen recently', credit > 4000 ? 'Credit above your 4,000 DZD comfort limit' : 'Credit under control', (c.purchases ?? 0) >= 4 ? 'Comes regularly' : 'Few visits so far'] },
      next: credit > 4000 ? { title: 'Settle the carnet gently on the next visit', why: 'The balance is above what you usually allow; regular customers settle more easily when asked early.' }
        : daysSince !== null && daysSince > 30 ? { title: 'Say hello — they have not come for a month', why: 'Regulars who skip a month often moved to another shop. A small welcome-back gesture works.' }
        : { title: L(`Offer a ${trait('Favourite aisle').toLowerCase()} bundle`, `Proposer un lot « ${tw(trait('Favourite aisle')).toLowerCase()} »`, `اقترح عرضًا مجمّعًا من ${tw(trait('Favourite aisle'))}`), why: 'They already buy these products separately; a bundle raises the basket without discounting everything.' },
      timeline: Array.from({ length: Math.min(5, c.purchases ?? 0) }, (_, i) => ({ date: iso(i * 6 + (h(c.id) % 4)), text: `${L('Purchase', 'Achat', 'شراء')} · ${fmtN(Math.round((c.avg_purchase ?? 600) * (0.7 + (i % 3) * 0.25)))} DZD`, kind: 'sale' })),
    };
  }
  if (p === 'ecommerce') {
    const orders = (D.orders ?? []).filter((o: any) => o.customer_id === c.id);
    const delivered = orders.filter((o: any) => o.status === 'delivered');
    const failed = orders.filter((o: any) => ['returned', 'cancelled'].includes(o.status));
    const value = delivered.reduce((a: number, o: any) => a + o.total, 0);
    const rate = orders.length ? Math.round((delivered.length / orders.length) * 100) : null;
    const score = Math.min(95, 35 + delivered.length * 9 - failed.length * 12);
    return {
      headline: failed.length >= 2 ? 'Orders often, but deliveries fail' : delivered.length >= 3 ? 'A repeat online customer' : 'A recent online customer',
      summary: L(`${orders.length} orders, ${delivered.length} delivered (${fmtN(value)} DZD). Came from ${trait('Came from')}, ships to ${c.region}.`, `${orders.length} commandes, ${delivered.length} livrées (${fmtN(value)} DZD). Venu(e) via ${tw(trait('Came from'))}, livré(e) à ${c.region}.`, `${orders.length} طلبات، ${delivered.length} مُسلّمة (${fmtN(value)} دج). جاء عن طريق ${tw(trait('Came from'))}، والتوصيل إلى ${c.region}.`),
      metrics: [['Orders', String(orders.length)], ['Delivered', rate === null ? '—' : `${rate}%`, rate !== null && rate < 70 ? 'critical' : 'success'], ['Delivered value', `${fmtN(value)} DZD`], ['Failed / returned', String(failed.length), failed.length >= 2 ? 'warning' : undefined]],
      ties: [['Came from', trait('Came from')], ['Likes', trait('Likes')], ['Ships to', c.region], ['Pays', trait('Pays')]],
      products: [...new Map(orders.map((o: any) => [o._product?.name, o])).keys()].filter(Boolean).slice(0, 4).map((name, k) => ({ name, share: [45, 30, 15, 10][k] })),
      health: { score, label: score >= 70 ? 'Valuable' : score >= 45 ? 'Promising' : 'Risky', drivers: [failed.length >= 2 ? L(`${failed.length} failed deliveries cost you about ${fmtN(failed.length * 450)} DZD in shipping`, `${failed.length} livraisons échouées vous ont coûté environ ${fmtN(failed.length * 450)} DZD de transport`, `${failed.length} توصيلات فاشلة كلّفتك حوالي ${fmtN(failed.length * 450)} دج شحنًا`) : 'Accepts deliveries', delivered.length >= 3 ? 'Reorders without ads' : 'Still needs ads to come back', L(`${c.region}: ${c.region === 'Constantine' ? 'high' : 'normal'} delivery failure area`, `${c.region} : zone à taux d’échec de livraison ${c.region === 'Constantine' ? 'élevé' : 'normal'}`, `${c.region}: منطقة نسبة فشل التوصيل فيها ${c.region === 'Constantine' ? 'مرتفعة' : 'عادية'}`)] },
      next: failed.length >= 2 ? { title: 'Confirm by phone or ask for a deposit next time', why: 'Two or more refused parcels. Confirming first protects shipping costs — this is about the order, not a judgement of the customer.' }
        : { title: L(`Send a WhatsApp offer on ${trait('Likes').toLowerCase()} products`, `Envoyer une offre WhatsApp sur les produits ${tw(trait('Likes')).toLowerCase()}`, `أرسل عرضًا عبر واتساب على منتجات ${tw(trait('Likes'))}`), why: 'Repeat buyers who get a personal message reorder without paying for ads again.' },
      timeline: orders.slice(0, 5).map((o: any) => ({ date: o.ordered_at, text: `${o.external_ref} · ${o._product?.name ?? ''} · ${o.status}`, kind: o.status })),
    };
  }
  const contracts = (D['/contracts']?.() ?? []).filter((x: any) => x.customer === c.name);
  const projects = (D.projects ?? []).filter((x: any) => x.customer_id === c.id);
  const invoices = (D.invoices ?? []).filter((x: any) => x.customer_id === c.id);
  const open = invoices.filter((x: any) => x.status !== 'paid');
  const overdue = open.filter((x: any) => x.days_overdue > 0);
  const share = D['/crm/overview']?.().concentration.customers.find((x: any) => x.id === c.id)?.sharePct ?? null;
  const renewal = contracts.find((x: any) => x.renewal_on)?.renewal_on ?? null;
  const score = Math.min(95, 50 + contracts.length * 10 + projects.length * 5 - overdue.length * 6 - (trait('Pays').startsWith('Pays late') ? 10 : 0));
  return {
    headline: share && share > 15 ? 'One of your key accounts' : contracts.length ? 'A contract client' : 'A project client',
    summary: L(`${trait('Sector')} client in ${c.city}. ${share ? `Brings ${share}% of your revenue. ` : ''}${contracts.length} contract(s), ${projects.length} project(s), ${open.length} open invoice(s).`, `Client du secteur ${tw(trait('Sector')).toLowerCase()} à ${c.city}. ${share ? `Représente ${share} % de votre chiffre d’affaires. ` : ''}${contracts.length} contrat(s), ${projects.length} projet(s), ${open.length} facture(s) ouverte(s).`, `عميل من قطاع ${tw(trait('Sector'))} في ${c.city}. ${share ? `يمثل ${share}% من إيراداتك. ` : ''}${contracts.length} عقد، ${projects.length} مشروع، ${open.length} فاتورة مفتوحة.`),
    metrics: [['Revenue (6 months)', `${fmtN(c.total_spent)} DZD`], ['Share of revenue', share ? `${share}%` : '< 2%', share && share > 20 ? 'warning' : undefined], ['Open invoices', `${fmtN(open.reduce((a: number, x: any) => a + x.amount - x.paid_amount, 0))} DZD`, overdue.length ? 'critical' : undefined], ['Renewal', renewal ? ymdLabel(renewal) : 'No contract to renew']],
    ties: [['Sector', trait('Sector')], ['Buys', trait('Buys')], ['Relationship', trait('Relationship')], ['Pays', trait('Pays')]],
    products: [...contracts.map((x: any) => x.title), ...projects.map((x: any) => x.name)].slice(0, 4).map((name, k) => ({ name, share: [50, 25, 15, 10][k] })),
    health: { score, label: score >= 70 ? 'Healthy' : score >= 45 ? 'Watch' : 'At risk', drivers: [overdue.length ? L(`${overdue.length} overdue invoice(s)`, `${overdue.length} facture(s) en retard`, `${overdue.length} فاتورة متأخرة`) : 'No overdue invoices', renewal ? L(`Renewal on ${ymdLabel(renewal)}`, `Renouvellement le ${ymdLabel(renewal)}`, `التجديد في ${ymdLabel(renewal)}`) : 'No recurring contract yet', share && share > 20 ? 'High dependency: losing them would hurt' : 'Healthy share of revenue'] },
    next: renewal ? { title: 'Start the renewal conversation now', why: 'Renewals agreed 30+ days early are rarely lost. Bring the year’s intervention report as proof of value.' }
      : overdue.length ? { title: 'Call the finance contact about overdue invoices', why: 'A call before day 45 recovers most late invoices without hurting the relationship.' }
      : { title: L(`Propose a ${trait('Buys').toLowerCase()} maintenance contract`, `Proposer un contrat d’entretien (${tw(trait('Buys')).toLowerCase()})`, `اقترح عقد صيانة (${tw(trait('Buys'))})`), why: 'Similar clients moved from one-off projects to recurring contracts within a year.' },
    contacts: [{ name: pickBy(c.id + 'n', ['M. Bensalem', 'Mme Haddad', 'M. Cherif', 'Mme Boudiaf']), role: 'Decision maker' }, { name: pickBy(c.id + 'f', ['Mme Larbi', 'M. Saadi', 'Mme Khelifi']), role: 'Finance / payments' }],
    timeline: [...invoices.slice(0, 3).map((x: any) => ({ date: x.issued_on, text: `${x.number} · ${fmtN(x.amount)} DZD · ${x.status === 'paid' ? L('paid', 'payée', 'مدفوعة') : x.days_overdue > 0 ? L(`${x.days_overdue} days late`, `${x.days_overdue} jours de retard`, `متأخرة ${x.days_overdue} يومًا`) : L('not yet due', 'pas encore échue', 'لم يحن أجلها')}`, kind: x.status })),
      ...projects.slice(0, 2).map((x: any) => ({ date: x.starts_on, text: `${L('Project', 'Projet', 'مشروع')}: ${x.name}`, kind: 'project' }))].sort((a, b) => String(b.date).localeCompare(String(a.date))),
  };
}
const fmtN = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ');
const ymdLabel = (d: string) => new Date(d).toLocaleDateString(({ en: 'en-GB', fr: 'fr-FR', ar: 'ar-DZ' })[lng()], { day: 'numeric', month: 'short', year: 'numeric' });
