/**
 * Mock fixtures for the operational sections that had no demo data: tasks and notices, approvals and prepared actions,
 * analysis findings, customer and product analytics, team members, onboarding. Built from each persona's own
 * people, products and customers so every page shows a realistic, consistent picture. Synthetic data only.
 */
import { iso, ymd, type ProfileId } from './personas';

type P = { id: string; full_name: string; job_title?: string; department?: string | null; skills?: string[]; status?: string };

const SHOP_TEAM: P[] = [
  { id: 'emp-owner', full_name: 'Samir Boudiaf', job_title: 'Owner', department: null, skills: ['Purchasing', 'Cash'], status: 'active' },
  { id: 'emp-s2', full_name: 'Yacine Hamdi', job_title: 'Cashier', department: null, skills: ['Till'], status: 'active' },
  { id: 'emp-s3', full_name: 'Fatima Zahra Mekki', job_title: 'Shelves & stock', department: null, skills: ['Stock counts'], status: 'active' },
];
const ECOM_TEAM: P[] = [
  { id: 'emp-owner', full_name: 'Lina Kaci', job_title: 'Owner', department: 'Direction', skills: ['Ads', 'Suppliers'], status: 'active' },
  { id: 'emp-e2', full_name: 'Sofiane Rahmani', job_title: 'Order confirmation', department: 'Operations', skills: ['Phone confirmation'], status: 'active' },
  { id: 'emp-e3', full_name: 'Amel Tlemçani', job_title: 'Ads & content', department: 'Marketing', skills: ['Meta Ads', 'TikTok'], status: 'active' },
  { id: 'emp-e4', full_name: 'Nadir Haddad', job_title: 'Warehouse & packing', department: 'Operations', skills: ['Packing', 'Returns'], status: 'active' },
];

export function team(p: ProfileId, D: any): P[] {
  return p === 'shop' ? SHOP_TEAM : p === 'ecommerce' ? ECOM_TEAM : (D.people ?? []);
}

// ───────────── tasks ─────────────
type T = [title: string, who: number, status: string, priority: string, dueInDays: number, description: string, expected: string, extra?: Record<string, unknown>];
const TASKS: Record<ProfileId, T[]> = {
  shop: [
    ['Order 20% more milk for Friday', 0, 'in_progress', 'high', 1, 'Call Laiterie Distribution Centre before noon.', 'Milk on the shelf all Friday.'],
    ['Count the dairy shelf', 2, 'assigned', 'medium', 2, 'Full count of milk, yogurt and cheese.', 'Count entered in Products & Stock.'],
    ['Put coffee next to sugar with a pack price', 2, 'accepted', 'medium', 3, 'Move Café moulu 250 g beside Sucre 1 kg and add a pack price card.', 'Pack price visible on the shelf.'],
    ['Change the cooking oil price label to 340 DZD', 1, 'completed', 'medium', -2, 'New label on every shelf position.', 'All labels show 340 DZD.', { completion_evidence: 'Photo of the shelf sent on WhatsApp.' }],
    ['Call Houria Kaci, Mohamed Hadj and the Larbi family', 0, 'accepted', 'medium', 2, 'They have not bought for 5 weeks. Ask if anything is wrong.', 'Each customer called once.', { delay_reason: 'Busy with the supplier delivery.' }],
    ['Return the damaged yogurt crate', 2, 'missed', 'medium', -9, 'Give the crate back to the delivery driver with the note.', 'Credit note from the supplier.', { missed_at: iso(8) }],
    ['Clean the fridge and check its temperature', 1, 'completed', 'low', -1, 'Weekly fridge check.', 'Fridge at 4 °C or below.', { completion_evidence: '3 °C at 18:00.' }],
    ['Prepare the Ramadan order list', 0, 'backlog', 'medium', 14, 'Dates, semolina, milk and oil quantities for the 3 weeks before Ramadan.', 'Order list ready for suppliers.', { is_draft: true }],
  ],
  ecommerce: [
    ['Call the 4 orders waiting for confirmation', 1, 'in_progress', 'high', 0, 'Orders older than 24 h. Confirm address and payment on delivery.', 'Each order confirmed or cancelled.'],
    ['Pause the TikTok “Gadgets vidéos UGC” campaign', 2, 'assigned', 'medium', 1, 'Loses 34,000 DZD after delivery over 90 days.', 'Campaign paused in TikTok Ads Manager.'],
    ['Reconcile Rapido Colis settlement of 18 Dec', 0, 'accepted', 'high', 2, 'Match the settlement statement to delivered COD orders.', 'Every COD order marked paid or missing.'],
    ['Pack and ship 14 confirmed orders', 3, 'completed', 'medium', -1, 'Orders confirmed yesterday.', 'Tracking numbers entered.', { completion_evidence: '14 tracking numbers in Orders.' }],
    ['Write 3 new captions for the hair brush', 2, 'submitted_for_review', 'medium', 2, 'French and Arabic, product benefits first.', 'Three captions approved.'],
    ['Collect 4 returned parcels from EcoLivraison', 3, 'overdue', 'medium', -1, 'Returned parcels waiting at the Constantine hub.', 'Parcels back in stock.', { delay_reason: 'Hub closed on Thursday.' }],
    ['Check the stock of the mini blender', 3, 'missed', 'medium', -10, 'Count units and compare with orders in progress.', 'Count entered.', { missed_at: iso(9) }],
    ['Ask 2 suppliers for a quote on phone cases', 0, 'backlog', 'low', 10, 'Compare with the current supplier price.', 'Two written quotes.', { is_draft: true }],
    ['Confirm the new delivery price list with Rapido Colis', 0, 'accepted', 'medium', 3, 'New prices from January.', 'Signed price list.', { blocker: 'Waiting for their account manager.' }],
  ],
  sme: [
    ['Send the CVC milestone 2 invoice to Groupe Hôtelier', 3, 'in_progress', 'high', 1, 'Milestone “Approvisionnement” is done.', 'Invoice issued and sent.'],
    ['Escalate the late Froid Industriel delivery', 5, 'assigned', 'high', 0, 'Blocks the Rénovation électrique atelier 2 project.', 'New delivery date in writing.'],
    ['Prepare the renewal offer for Clinique Les Oliviers', 1, 'accepted', 'high', 6, 'Contract ends in 38 days.', 'Offer sent to the client.'],
    ['Chase invoice INV-2026-0108 (Hôtel Sahel Oran)', 3, 'in_progress', 'medium', 2, 'Call and email accounts payable.', 'Payment date agreed.'],
    ['Update the safety file for the Bab Ezzouar site', 2, 'completed', 'medium', -3, 'Before the next inspection.', 'Updated file on the shared drive.', { completion_evidence: 'File version 4 uploaded.' }],
    ['Plan the energy audit at Usine Textile Sidi Moussa', 2, 'submitted_for_review', 'medium', 4, 'Two days on site with one technician.', 'Plan approved by the client.'],
    ['Review the HVAC spare parts stock', 2, 'missed', 'medium', -12, 'Monthly check.', 'Stock list updated.', { missed_at: iso(11) }],
    ['Train a second person on the TGBT panels', 4, 'backlog', 'medium', 21, 'Only one technician knows the process today.', 'A backup person trained.', { is_draft: true }],
    ['Collect the signed reception report for Centre Commercial', 1, 'blocked', 'medium', 2, 'Needed before the final invoice.', 'Signed report scanned.', { blocker: 'Client director on leave until next week.' }],
  ],
};

export function tasks(p: ProfileId, D: any) {
  const ppl = team(p, D);
  return TASKS[p].map(([title, who, status, priority, due, description, expected, extra], i) => {
    const a = ppl[who % Math.max(1, ppl.length)];
    return {
      id: `task-${p}-${i + 1}`, title, assignee: a?.full_name ?? null, assignee_employee_id: a?.id ?? null, status, priority, due_at: iso(-due, 17), is_draft: false,
      description, expected_outcome: expected, creator: ppl[0]?.full_name ?? null, created_by_ai_job_id: null, blocker: null, delay_reason: null, completion_evidence: null, missed_at: null,
      strategy_action_id: null, created_at: iso(Math.max(1, -due + 6)), ...extra,
      events: [
        { id: `te-${i}-1`, type: 'created', to_status: 'backlog', created_at: iso(Math.max(1, -due + 6), 9), actor_name: ppl[0]?.full_name ?? null, actor_type: 'user', data: {} },
        { id: `te-${i}-2`, type: 'assigned', to_status: 'assigned', created_at: iso(Math.max(1, -due + 5), 10), actor_name: ppl[0]?.full_name ?? null, actor_type: 'user', data: {} },
        ...(status !== 'assigned' && status !== 'backlog' ? [{ id: `te-${i}-3`, type: 'status_changed', to_status: status, created_at: iso(Math.max(0, -due + 1), 15), actor_name: a?.full_name ?? null, actor_type: 'user', data: {} }] : []),
      ],
      explanations: status === 'missed' || status === 'overdue' ? [{ id: `tx-${i}`, author: a?.full_name, body: (extra?.delay_reason as string) ?? 'I did not have the time that week.', created_at: iso(1) }] : [],
    };
  });
}

// ───────────── accountability notices ─────────────
export function warnings(p: ProfileId, D: any) {
  const ppl = team(p, D); const all = tasks(p, D);
  const late = all.filter((x) => x.status === 'missed');
  const byWho = new Map<string, any[]>(); late.forEach((x) => byWho.set(x.assignee_employee_id ?? '', [...(byWho.get(x.assignee_employee_id ?? '') ?? []), x]));
  return [...byWho].map(([eid, list], i) => {
    const person = ppl.find((x) => x.id === eid);
    return { id: `warn-${p}-${i + 1}`, employee_id: eid, full_name: person?.full_name ?? '—', level: 'orange', missed_count: 3,
      period_start: ymd(30), period_end: ymd(0), status: i === 0 ? 'open' : 'acknowledged', rule: { orangeAt: 3, redAt: 5, periodDays: 30, graceHours: 24 }, report: null, ai_summary: null,
      delivered_at: iso(2), acknowledged_at: i === 0 ? null : iso(1), resolved_at: null, resolution_note: null, _tasks: list };
  });
}

// ───────────── approvals and prepared actions ─────────────
const APPROVALS: Record<ProfileId, [summary: string, risk: number, by: string, target: string, consequences: string, changes: Record<string, unknown>, status: string][]> = {
  shop: [
    ['Raise the price of Huile de table 1 L from 330 to 340 DZD', 3, 'Samir Boudiaf', 'Huile de table 1 L', 'The new price is used for every sale recorded from now on.', { product: 'Huile de table 1 L', price_before: '330 DZD', price_after: '340 DZD' }, 'pending'],
    ['Create a list of 3 regular customers to call', 2, 'AI assistant', 'Customers', 'A call list is created. Nobody is contacted automatically.', { list: 'Regulars who stopped coming', customers: 'Houria Kaci, Mohamed Hadj, Famille Larbi' }, 'approved'],
  ],
  ecommerce: [
    ['Pause the TikTok campaign “Gadgets vidéos UGC”', 4, 'Amel Tlemçani', 'TikTok Ads — Gadgets vidéos UGC', 'Ads stop showing within an hour. Spend stops.', { platform: 'TikTok Ads', campaign: 'Gadgets vidéos UGC', change: 'Active → Paused' }, 'pending'],
    ['Move 900 DZD/day from TikTok to the Meta retargeting campaign', 4, 'AI assistant', 'Meta Ads — Retargeting visiteurs 30 jours', 'Daily budget changes on both platforms.', { from: 'TikTok — Gadgets vidéos UGC', to: 'Meta — Retargeting visiteurs 30 jours', amount: '900 DZD per day' }, 'pending'],
    ['Cancel 2 orders unconfirmed after 72 hours', 3, 'Sofiane Rahmani', '2 orders', 'Orders are marked cancelled; stock is released.', { orders: 'NV-1702, NV-1709' }, 'approved'],
    ['Lower the delivery price shown for Constantine to 600 DZD', 3, 'Lina Kaci', 'Store delivery settings', 'Customers in Constantine see the new price at checkout.', { region: 'Constantine', before: '750 DZD', after: '600 DZD' }, 'approved'],
    ['Send a win-back message to 42 customers', 4, 'AI assistant', 'Customers who bought twice and stopped', 'A message is sent through WhatsApp Business.', { customers: 42, channel: 'WhatsApp Business' }, 'rejected'],
  ],
  sme: [
    ['Purchase 6 TGBT panels from Électro Distribution — 1,380,000 DZD', 4, 'Khaled Benali', 'Purchase order PO-2026-0412', 'A purchase order is sent to the supplier. Payment at 30 days.', { supplier: 'Électro Distribution', items: '6 × TGBT panel 400 A', amount: '1,380,000 DZD', project: 'Rénovation électrique atelier 2' }, 'pending'],
    ['Renewal offer to Clinique Les Oliviers — +6%', 3, 'Yacine Djebbar', 'Contract CT-2024-007', 'The offer document is sent to the client for signature.', { client: 'Clinique Les Oliviers', price_change: '+6%', term: '24 months' }, 'pending'],
    ['Write off invoice INV-2026-0061 (85,000 DZD)', 3, 'Samia Lounis', 'Invoice INV-2026-0061', 'The amount is removed from receivables. Cannot be undone without a new invoice.', { invoice: 'INV-2026-0061', amount: '85,000 DZD', reason: 'Client closed' }, 'pending'],
    ['Assign Farid Mansouri as backup on TGBT panels', 2, 'Nadia Ferhat', 'Team responsibilities', 'Farid Mansouri gets the process and its tasks.', { person: 'Farid Mansouri', process: 'TGBT panels' }, 'approved'],
  ],
};
export function approvals(p: ProfileId) {
  return APPROVALS[p].map(([summary, risk, by, target, consequences, changes, status], i) => ({
    id: `apr-${p}-${i + 1}`, summary, risk_level: risk, requested_by_name: by === 'AI assistant' ? null : by, requested_by_ai_job_id: by === 'AI assistant' ? `job-${i}` : null, target, consequences, scope: 'This item only',
    changes, payload_hash: `mock-${p}-${i}`, requires_explicit_confirmation: risk >= 4, subject_type: 'action', status, created_at: iso(i + 1, 10),
    decided_at: status === 'pending' ? null : iso(i, 16), decided_by_name: status === 'pending' ? null : by === 'AI assistant' ? 'Owner' : by, decision_note: status === 'rejected' ? 'Not before the holidays.' : null,
  }));
}

export function actions(p: ProfileId) {
  return approvals(p).map((a, i) => ({
    id: `act-${p}-${i + 1}`, title: a.summary, kind: /list|message/i.test(a.summary) ? 'outreach_list' : /price/i.test(a.summary) ? 'update_product_price' : /assign|backup/i.test(a.summary) ? 'create_tasks' : 'connector_action',
    risk_level: a.risk_level, status: a.status === 'pending' ? 'pending_approval' : a.status === 'approved' ? 'completed' : 'rejected', prepared_by_ai_job_id: a.requested_by_ai_job_id, created_at: a.created_at,
    executed_at: a.status === 'approved' ? a.decided_at : null, irreversible: a.risk_level >= 4, preview: { target: a.target, consequences: a.consequences, scope: a.scope, changes: a.changes },
    result: a.status === 'approved' ? { done: true } : null, error: null, payload_hash: a.payload_hash, rollback: false, provider_confirmation: null,
  }));
}

// ───────────── analysis findings (finance / customers / products) ─────────────
type F = [module: string, title: string, summary: string, severity: string, evidenceClass: string, confidence: number];
const FINDINGS: Record<ProfileId, F[]> = {
  shop: [
    ['finance', 'Sales are 4% higher than the month before', 'Weekday mornings grew most; weekends are stable.', 'positive', 'calculated', 0.8],
    ['finance', 'Rent and wages are 84% of expenses', 'Two fixed costs dominate. Other costs are small and stable.', 'info', 'verified_internal', 0.9],
    ['products', 'Cooking oil margin fell to 12%', 'Supplier cost went up 8% while the shelf price stayed the same.', 'warning', 'verified_internal', 0.9],
    ['products', 'Coffee and sugar sell together 46 times a month', 'A pack price could lift the average basket.', 'positive', 'verified_internal', 0.75],
    ['customers', '9 of 12 regular customers came this week', '3 have not come for 5 weeks.', 'info', 'verified_internal', 0.7],
  ],
  ecommerce: [
    ['finance', 'Contribution after ads is 29% of delivered sales', '317,800 DZD in 30 days, up from 24% the month before.', 'positive', 'calculated', 0.85],
    ['finance', 'Couriers settle within 7 days on average', '144,000 DZD delivered and not yet settled, within the usual delay.', 'info', 'verified_internal', 0.9],
    ['products', 'Brosse lissante earns the best margin per order', 'Low return rate and good delivery success.', 'positive', 'calculated', 0.8],
    ['products', 'Tapis de yoga keeps 5% after delivery costs', 'Price or bundle change needed to make it worth advertising.', 'warning', 'calculated', 0.75],
    ['customers', 'Repeat customers spend 2.3× more', '19% of customers placed a second order within 60 days.', 'positive', 'calculated', 0.7],
    ['customers', 'Constantine deliveries fail more often', '31% with EcoLivraison, against 7% elsewhere with Rapido Colis.', 'warning', 'verified_internal', 0.85],
  ],
  sme: [
    ['finance', 'Invoiced revenue is 7.9% above the previous quarter', 'Installation and audit work grew; maintenance is stable.', 'positive', 'calculated', 0.85],
    ['finance', 'Cash dips to 380,000 DZD in mid-January', 'Quarterly tax and salaries fall in the same week. It recovers the week after.', 'warning', 'calculated', 0.75],
    ['products', 'Energy audits have the highest margin (63%)', 'Small volume, fast to deliver.', 'positive', 'verified_internal', 0.85],
    ['products', 'Facility management margin is 29%', 'Below the 35% target for maintenance contracts.', 'warning', 'calculated', 0.7],
    ['customers', '2 clients bring 46.8% of revenue', 'Groupe Hôtelier El Djazair and Clinique Les Oliviers.', 'info', 'verified_internal', 0.9],
    ['customers', '3 contracts renew in the next 90 days', 'Worth 7.7 M DZD a year together.', 'positive', 'verified_internal', 0.9],
  ],
};
export function findings(p: ProfileId, module: string | null) {
  return FINDINGS[p].filter(([m]) => !module || m === module).map(([m, title, summary, severity, ec, confidence], i) => ({
    id: `fnd-${p}-${m}-${i}`, module_id: m, title, summary, severity, evidence_class: ec, confidence, created_at: iso(i + 1), period_start: ymd(30), period_end: ymd(0), limitations: [],
    evidence: [{ label: 'From your records', evidence_class: ec, excerpt: summary, period_start: ymd(30), period_end: ymd(0) }],
  }));
}

// ───────────── customer and product analytics ─────────────
export function customerIntel(p: ProfileId, D: any) {
  const cs: any[] = D.custs ?? [];
  const spent = (c: any) => c.total_spent ?? c.revenue ?? c.lifetime_value ?? 0;
  const sorted = [...cs].sort((a, b) => spent(b) - spent(a));
  const total = sorted.reduce((a, c) => a + spent(c), 0) || 1;
  const atRisk = cs.filter((c) => (c.purchases ?? 0) >= 2).slice(0, 8).map((c, i) => ({ id: c.id, name: c.name, email: c.email ?? '', transactions: c.purchases ?? 2, lifetime_value: spent(c), last_purchase: ymd(40 + i * 6), days_inactive: 40 + i * 6 }));
  const seg = (s: string) => cs.filter((c) => c.segment === s).length;
  return {
    activeCustomers: cs.filter((c) => (c.purchases ?? 1) > 0).length, repeatRatePct: Math.round((cs.filter((c) => (c.purchases ?? 0) >= 2).length / Math.max(1, cs.length)) * 100),
    revenuePerCustomer: Math.round(total / Math.max(1, cs.length)), atRisk, inactivityDays: 35, limitations: [],
    segments: [{ segment: 'loyal', customers: seg('loyal') || 4 }, { segment: 'recent', customers: seg('returning') || 3 }, { segment: 'occasional', customers: seg('one_time') || 5 }, { segment: 'at_risk', customers: atRisk.length }, { segment: 'lapsed', customers: seg('no_purchases') || 2 }],
    topCustomers: sorted.slice(0, 5).map((c) => ({ id: c.id, name: c.name, revenue: spent(c) })), top3SharePct: Math.round((sorted.slice(0, 3).reduce((a, c) => a + spent(c), 0) / total) * 100),
  };
}
export function productIntel(p: ProfileId, D: any) {
  const src: any[] = p === 'sme' ? (D.services ?? []).map((s: any) => ({ id: s.id, name: s.name, sku: null, category: s.category, units: s.lines_90 ?? 2, revenue: s.revenue_90 ?? s.revenue_6m ?? 0, margin_pct: s.margin_pct ?? null }))
    : (D.items ?? []).map((i: any) => ({ id: i.id, name: i.name, sku: i.sku ?? null, category: i.category, units: Math.round((i.perDay ?? 1) * 30), revenue: Math.round((i.perDay ?? 1) * 30 * (i.price ?? 0)), margin_pct: i.marginPct ?? null }));
  const total = src.reduce((a, x) => a + x.revenue, 0) || 1;
  const products = src.sort((a, b) => b.revenue - a.revenue).map((x) => ({ ...x, revenue_share_pct: Math.round((x.revenue / total) * 1000) / 10 }));
  const pairs = p === 'sme' ? [] : products.slice(0, 6).flatMap((a, i) => products.slice(i + 1, i + 2).map((b) => ({ a_id: a.id, a_name: a.name, b_id: b.id, b_name: b.name, together: 40 - i * 6 })));
  return { products, pairs, limitations: [] };
}

// ───────────── people detail and onboarding ─────────────
export function person(p: ProfileId, D: any, id: string) {
  const e = team(p, D).find((x) => x.id === id); if (!e) return null;
  const mine = tasks(p, D).filter((x) => x.assignee_employee_id === id);
  return { ...e, email: null, phone: '0550 00 00 00', manager_id: null, manager_name: null, department_id: null, responsibilities: e.skills ?? [], tasks: mine,
    warnings: warnings(p, D).filter((w) => w.employee_id === id).map(({ _tasks, ...w }) => w), approvedActions: [],
    activity: mine.flatMap((x) => x.events.map((ev: any) => ({ created_at: ev.created_at, title: x.title, to_status: ev.to_status }))).sort((a: any, b: any) => b.created_at.localeCompare(a.created_at)) };
}
export const onboarding = () => ({ steps: { business: 'done', goals: 'done', places: 'done', data: 'done', team: 'skipped', review: null }, completedAt: null, company: null, roles: [] });
