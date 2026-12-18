import type { Db } from '../../db/pool.js';
import { many, one } from '../../db/pool.js';
import { drain } from '../../core/queue.js';
import { createTask, taskEvent } from '../../team/tasks.js';
import { evaluateDeadlines } from '../../team/accountability.js';
import { issueInvoice, recordInvoicePayment } from '../../modules/company.js';
import { type Api, addMember, daysAgo, inTenant, iso, prng, type Session, signUp, today, ymd, DAY } from './common.js';

/**
 * General SME persona — Demo Atlas Services, Algiers: B2B technical services and maintenance, 18 people,
 * 6 months of history. Built-in scenarios (spec §5.4–5.5): slowing client payments with obligations due
 * (liquidity), a project with margin erosion, a project delayed by a single supplier, two dominant clients,
 * a key-person dependency, an objective behind plan, a contract date to verify, and missed-task patterns.
 */
export const SME = {
  email: 'sme.owner@ignite3.test', password: 'TestOnly-SME-2026!',
  users: [
    { email: 'sme.finance@ignite3.test', password: 'TestOnly-SMEFin-2026!', role: 'finance_manager', name: 'Samia L.' },
    { email: 'sme.sales@ignite3.test', password: 'TestOnly-SMESales-2026!', role: 'sales_manager', name: 'Yacine D.' },
    { email: 'sme.ops@ignite3.test', password: 'TestOnly-SMEOps-2026!', role: 'operations_manager', name: 'Farid M.' },
    { email: 'sme.employee@ignite3.test', password: 'TestOnly-SMEEmp-2026!', role: 'employee', name: 'Omar Z.' },
  ],
};

const DEPTS = ['Direction', 'Commercial', 'Opérations', 'Finance', 'RH & Administration', 'Achats'];
const STAFF: [string, string, string, string[]][] = [
  ['Samia L.', 'Directrice financière', 'Finance', ['comptabilité', 'trésorerie', 'fiscalité']], ['Hakim B.', 'Comptable', 'Finance', ['facturation', 'comptabilité']],
  ['Yacine D.', 'Directeur commercial', 'Commercial', ['négociation', 'grands comptes']], ['Rym K.', 'Chargée d’affaires', 'Commercial', ['prospection', 'devis']],
  ['Nassim O.', 'Chargé d’affaires', 'Commercial', ['prospection', 'hôtellerie']], ['Lamia T.', 'Assistante commerciale', 'Commercial', ['devis', 'relation client']],
  ['Farid M.', 'Directeur des opérations', 'Opérations', ['planification', 'CVC', 'gestion de projet']], ['Mourad S.', 'Technicien senior groupes électrogènes', 'Opérations', ['groupes électrogènes', 'diagnostic moteur']],
  ['Omar Z.', 'Technicien CVC', 'Opérations', ['CVC', 'froid']], ['Bilal R.', 'Technicien CVC', 'Opérations', ['CVC']], ['Sid Ali K.', 'Électricien', 'Opérations', ['électricité', 'tableaux électriques']],
  ['Riad N.', 'Électricien', 'Opérations', ['électricité']], ['Kamel H.', 'Technicien polyvalent', 'Opérations', ['plomberie', 'CVC']],
  ['Nadia F.', 'Responsable RH & administration', 'RH & Administration', ['RH', 'administration', 'contrats']], ['Khaled B.', 'Chargé des achats', 'Achats', ['achats', 'logistique']],
  ['Amina C.', 'Chargée qualité & projets', 'Opérations', ['qualité', 'gestion de projet', 'audit énergétique']], ['Selma H.', 'Analyste', 'Direction', ['analyse', 'audit énergétique', 'Excel']],
];
const SERVICES: [string, string, number | null, number | null][] = [
  ['Maintenance préventive CVC (contrat)', 'Maintenance', 180000, 108000], ['Installation de climatisation', 'Installation', null, null], ['Dépannage électrique', 'Dépannage', 45000, 26000],
  ['Audit énergétique', 'Conseil', 380000, 150000], ['Maintenance groupes électrogènes (contrat)', 'Maintenance', 150000, 95000], ['Facility management multi-technique', 'Maintenance', 420000, 300000],
];
const CLIENTS = ['Groupe Hôtelier El Djazair', 'Clinique Les Oliviers', 'Usine Textile Sidi Moussa', 'Banque Al Amana (siège)', 'Centre Commercial El Bahia', 'École privée Ibn Sina', 'Hôtel Sahel Oran',
  'Résidence Les Pins', 'Laboratoire Pharma Nour', 'Imprimerie Moderne', 'Agence Immobilière Atlas', 'Cabinet Médical Hydra', 'Restaurant Le Phénicien', 'Lycée International Cheraga', 'Pharmacie Centrale Kouba',
  'Bureau d’études Tassili', 'Entrepôt Logistique Rouiba', 'Salle de sport Vital', 'Supérette Chaîne Bon Prix', 'Cimenterie Rais Hamidou'];

export async function seedSme(call: Api) {
  const owner = await signUp(call, { email: SME.email, password: SME.password, fullName: 'Karim A.', company: 'Demo Atlas Services', edition: 'sme', currency: 'DZD', locale: 'fr' });
  await call(owner, 'POST', '/api/admin/subscription/payments', { planId: 'growth', billingCycle: 'monthly', amount: 0, currency: 'DZD', method: 'test', reference: 'Persona seed — synthetic test subscription', paidAt: ymd(today()) });
  await call(owner, 'PUT', '/api/profile', { identity: { legalName: 'Demo Atlas Services SPA', tradingName: 'Atlas Services', country: 'Algérie', city: 'Alger', founded: '2014', staffCount: 18 },
    industry: 'Services techniques B2B : maintenance CVC, électricité, groupes électrogènes, audits énergétiques', businessModels: ['b2b', 'services', 'retainers'],
    productsServices: 'Contrats de maintenance, installations, dépannages et audits énergétiques pour hôtels, cliniques, industries et bureaux.',
    targetCustomers: 'Hôtels, établissements de santé, sites industriels, banques et écoles en Algérois et à Oran.', salesChannels: ['vente directe', 'appels d’offres', 'recommandation'],
    existingTools: ['Excel', 'logiciel de comptabilité', 'WhatsApp'], objectives: [{ title: 'Améliorer la marge opérationnelle' }, { title: 'Livrer les projets à temps' }, { title: 'Accélérer les encaissements' }, { title: 'Croissance durable' }] });
  const dept: Record<string, string> = {};
  for (const d of DEPTS) dept[d] = (await call(owner, 'POST', '/api/departments', { name: d })).body.id;
  const emp: Record<string, string> = {};
  const ownerEmp = (await call(owner, 'GET', '/api/employees')).body.find((e: any) => e.full_name === 'Karim A.') ?? (await call(owner, 'GET', '/api/employees')).body[0];
  emp['Karim A.'] = ownerEmp.id;
  await call(owner, 'PATCH', `/api/employees/${ownerEmp.id}`, { jobTitle: 'Directeur général', departmentId: dept['Direction'] });
  for (const [n, t, d] of STAFF) emp[n] = (await call(owner, 'POST', '/api/employees', { fullName: n, jobTitle: t, departmentId: dept[d] })).body.id;
  for (const [n, , d] of STAFF) if (['Samia L.', 'Yacine D.', 'Farid M.', 'Nadia F.', 'Khaled B.'].includes(n)) await call(owner, 'PATCH', `/api/departments/${dept[d]}`, { managerEmployeeId: emp[n] });
  await call(owner, 'PATCH', `/api/departments/${dept['Direction']}`, { managerEmployeeId: emp['Karim A.'] });
  for (const u of SME.users) await addMember(call, owner, { email: u.email, password: u.password, fullName: u.name, roleKey: u.role, employeeId: emp[u.name] });
  for (const [n, , , skills] of STAFF) await call(owner, 'PUT', `/api/hr/employees/${emp[n]}/skills`, { skills });
  const svc: string[] = [];
  for (const [name, cat, price, cost] of SERVICES) svc.push((await call(owner, 'POST', '/api/services', { name, category: cat, unitPrice: price, unitCost: cost })).body.id);
  const cli: string[] = [];
  for (const [i, c] of CLIENTS.entries()) cli.push((await call(owner, 'POST', '/api/customers', { name: c, kind: 'business', city: i === 6 ? 'Oran' : 'Alger', email: `contact${i}@client.example` })).body.id);
  const supNames = [['Froid Industriel Import', 'Compresseurs et pièces CVC', 30, 25], ['Câbles & Équipements Électriques', 'Matériel électrique', 30, 5], ['Pièces Moteurs Diesel DZ', 'Pièces groupes électrogènes', 30, 10], ['Location Nacelles Express', 'Location matériel', 15, 2]] as const;
  const sup: string[] = [];
  for (const [n, c, t, l] of supNames) sup.push((await call(owner, 'POST', '/api/suppliers', { name: n, category: c, paymentTermsDays: t, leadTimeDays: l })).body.id);

  const R = prng(3303);
  const stats = await inTenant(owner, async (db) => {
    const uid = owner.userId;
    // ---- contracts (3 recurring) and the projects behind them ----
    const ct = async (c: number, s: number, title: string, value: number, billing: string, start: number, end: number | null, renewal: number | null) =>
      (await one(db, `INSERT INTO contracts (tenant_id, customer_id, service_id, title, value, billing, starts_on, ends_on, renewal_on, status, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,'active', true) RETURNING id`,
        [cli[c], svc[s], title, value, billing, ymd(daysAgo(start)), end === null ? null : ymd(daysAgo(end)), renewal === null ? null : ymd(daysAgo(renewal))])).id;
    const C = {
      hotel: await ct(0, 0, 'Maintenance préventive CVC — 4 hôtels', 640000, 'monthly', 320, -45, -40),
      clinic: await ct(1, 5, 'Facility management multi-technique', 420000, 'monthly', 320, -38, -38),
      usine: await ct(2, 4, 'Maintenance groupes électrogènes', 210000, 'monthly', 200, -165, -150),
      hotelInst: await ct(0, 1, 'Installation CVC — annexe hôtel Bab Ezzouar', 9500000, 'one_off', 120, -40, null),
      usineElec: await ct(2, 2, 'Rénovation électrique atelier 2', 4200000, 'one_off', 100, -10, null),
      bahia: await ct(4, 3, 'Audit énergétique du centre commercial', 1450000, 'one_off', 150, 60, null),
      banque: await ct(3, 1, 'Climatisation des bureaux du siège', 3100000, 'one_off', 170, 70, null),
      sahel: await ct(6, 3, 'Audit énergétique hôtel', 980000, 'one_off', 45, -30, null),
    };
    await db.query(`UPDATE contracts SET status = 'expired' WHERE id = ANY($1)`, [[C.bahia, C.banque]]);
    // ---- projects ----
    const pr = async (name: string, c: number, contract: string, s: number, mgr: string, value: number, est: number, start: number, due: number, status: string, extra: Record<string, unknown> = {}) =>
      (await one(db, `INSERT INTO projects (tenant_id, name, customer_id, contract_id, service_id, manager_employee_id, department_id, contract_value, estimated_cost, starts_on, due_on, status, blocker, dependency_supplier_id, completion_evidence, completed_on, synthetic)
        VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, true) RETURNING id`,
        [name, cli[c], contract, svc[s], emp[mgr], dept['Opérations'], value, est, ymd(daysAgo(start)), ymd(daysAgo(due)), status, extra.blocker ?? null, extra.supplier ?? null, extra.evidence ?? null, extra.completed ?? null])).id;
    const P = {
      hotelInst: await pr('Installation CVC — annexe Bab Ezzouar', 0, C.hotelInst, 1, 'Farid M.', 9500000, 6250000, 120, -40, 'active'),
      usineElec: await pr('Rénovation électrique atelier 2', 2, C.usineElec, 2, 'Amina C.', 4200000, 2900000, 100, 12, 'active', { blocker: 'Tableaux électriques TGBT en attente du fournisseur (commande de 9 semaines)', supplier: sup[0] }),
      bahia: await pr('Audit énergétique — Centre Commercial El Bahia', 4, C.bahia, 3, 'Amina C.', 1450000, 520000, 150, 75, 'completed', { evidence: 'Rapport d’audit remis et présenté le ' + ymd(daysAgo(78)), completed: ymd(daysAgo(78)) }),
      banque: await pr('Climatisation des bureaux — siège Banque Al Amana', 3, C.banque, 1, 'Farid M.', 3100000, 2000000, 170, 80, 'completed', { evidence: 'PV de réception signé', completed: ymd(daysAgo(82)) }),
      clinic: await pr('Remise à niveau groupes électrogènes — Clinique', 1, C.clinic, 4, 'Mourad S.', 1800000, 1150000, 60, -25, 'active'),
      ecole: await pr('Installation CVC — École privée Ibn Sina', 5, null as any, 1, 'Farid M.', 5200000, 3500000, -20, -110, 'planned'),
      sahel: await pr('Audit énergétique — Hôtel Sahel Oran', 6, C.sahel, 3, 'Selma H.', 980000, 380000, 45, -30, 'active'),
      pins: await pr('Démarrage facility management — Résidence Les Pins', 7, null as any, 5, 'Amina C.', 1600000, 1050000, 130, 95, 'completed', { evidence: 'Plan de maintenance validé, 1er mois réalisé', completed: ymd(daysAgo(97)) }),
    };
    const ms = async (p: string, name: string, due: number, done: number | null) => db.query(`INSERT INTO project_milestones (tenant_id, project_id, name, due_on, completed_on, evidence) VALUES (app_tenant(), $1,$2,$3,$4,$5)`,
      [p, name, ymd(daysAgo(due)), done === null ? null : ymd(daysAgo(done)), done === null ? null : 'Validé par le chef de projet']);
    for (const [n, due, done] of [['Études et plans', 110, 108], ['Livraison des équipements', 80, 78], ['Pose des réseaux', 45, 44], ['Mise en service', -4, null], ['Réception', -40, null]] as const) await ms(P.hotelInst, n, due, done);
    for (const [n, due, done] of [['Relevés et schémas', 90, 88], ['Câblage', 40, 38], ['Pose des TGBT', 15, null], ['Essais et réception', -5, null]] as const) await ms(P.usineElec, n, due, done);
    for (const [n, due, done] of [['Diagnostic', 50, 49], ['Remplacement pièces', 20, 18], ['Essais de charge', -10, null]] as const) await ms(P.clinic, n, due, done);
    for (const [n, due, done] of [['Collecte des factures', 35, 33], ['Visite sur site', 15, 14], ['Rapport', -20, null]] as const) await ms(P.sahel, n, due, done);
    for (const p of [P.bahia, P.banque, P.pins]) await ms(p, 'Réception', 80, 80);
    await ms(P.ecole, 'Études', -30, null);
    // costs: the hotel annex overruns (labour hours and copper prices), the others track their estimate
    const cost = async (p: string, kind: string, desc: string, amt: number, ago: number, s: number | null = null) => db.query(`INSERT INTO project_costs (tenant_id, project_id, kind, description, amount, incurred_on, supplier_id, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6, true)`, [p, kind, desc, amt, ymd(daysAgo(ago)), s === null ? null : sup[s]]);
    for (const [k, d, a, ago] of [['materials', 'Unités extérieures et gaines', 2400000, 85], ['labour', 'Main d’œuvre pose réseaux', 1650000, 50], ['materials', 'Câble cuivre (hausse de prix)', 980000, 35], ['subcontract', 'Calorifugeage sous-traité', 520000, 25], ['labour', 'Heures supplémentaires reprise des réseaux', 680000, 10]] as const) await cost(P.hotelInst, k, d, a, ago, k === 'materials' ? 0 : null);
    for (const [k, d, a, ago] of [['materials', 'Chemins de câbles', 450000, 60], ['labour', 'Câblage', 520000, 35]] as const) await cost(P.usineElec, k, d, a, ago, 1);
    await cost(P.bahia, 'labour', 'Audit et rapport', 480000, 80); await cost(P.banque, 'materials', 'Splits et cassettes', 1300000, 140, 0); await cost(P.banque, 'labour', 'Pose', 640000, 100);
    await cost(P.clinic, 'materials', 'Pièces moteurs', 300000, 30, 2); await cost(P.clinic, 'labour', 'Intervention', 150000, 15);
    await cost(P.sahel, 'labour', 'Visites et mesures', 160000, 14); await cost(P.pins, 'labour', 'Mise en place', 1000000, 100);
    // supplier purchases incl. a copper cable price rise
    const buy = async (s: number, ref: string, desc: string, qty: number, unit: number, ago: number, paid: boolean, project: string | null, due: number) => {
      const p = await one(db, `INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, received_at, total, paid_amount, due_date, project_id, created_by, synthetic) VALUES (app_tenant(), $1,$2,'received',$3,$4,$5,$6,$7,$8,$9,$10, true) RETURNING id`,
        [sup[s], ref, iso(daysAgo(ago)), ymd(daysAgo(ago - 5)), iso(daysAgo(ago - (s === 0 ? 12 : 4))), qty * unit, paid ? qty * unit : 0, ymd(daysAgo(due)), project, uid]);
      await db.query(`INSERT INTO purchase_lines (tenant_id, purchase_id, description, quantity, unit_cost, received_qty) VALUES (app_tenant(), $1,$2,$3,$4,$3)`, [p.id, desc, qty, unit]);
    };
    await buy(1, 'CEE-0912', 'Câble cuivre 3G2,5 (bobine 100 m)', 40, 9800, 140, true, null, 110);
    await buy(1, 'CEE-1021', 'Câble cuivre 3G2,5 (bobine 100 m)', 30, 11600, 40, false, P.usineElec, -12);
    await buy(0, 'FII-0877', 'Compresseurs scroll', 6, 210000, 95, true, null, 65);
    await buy(2, 'PMD-1102', 'Kits filtres et injecteurs', 12, 24000, 32, false, null, -8);
    await db.query(`INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, total, due_date, project_id, created_by, synthetic) VALUES (app_tenant(), $1, 'FII-TGBT-1180', 'ordered', $2, $3, 1850000, $4, NULL, $5, true)`,
      [sup[0], iso(daysAgo(55)), ymd(daysAgo(18)), ymd(daysAgo(-20)), uid]);
    await db.query(`INSERT INTO purchase_lines (tenant_id, purchase_id, description, quantity, unit_cost) SELECT app_tenant(), id, 'Tableaux TGBT 1250 A', 2, 925000 FROM purchases WHERE reference = 'FII-TGBT-1180'`);

    // ---- invoices & payments over 6 months: clients pay later and later over the last quarter ----
    let invoices = 0;
    const lateness = (issuedAgo: number, big: boolean) => issuedAgo > 120 ? R.int(0, 8) : big ? R.int(28, 48) : R.int(5, 22);
    const bill = async (c: number, amount: number, issuedAgo: number, desc: string, contract: string | null, project: string | null, termDays = 30) => {
      const inv = await issueInvoice(db, uid, 'DZD', { customerId: cli[c], contractId: contract, projectId: project, issuedOn: ymd(daysAgo(issuedAgo)), dueOn: ymd(daysAgo(issuedAgo - termDays)), amount, description: desc, synthetic: true });
      invoices++;
      const payAgo = issuedAgo - termDays - lateness(issuedAgo, c <= 1);
      if (payAgo > 0) await recordInvoicePayment(db, uid, inv.id, amount, ymd(daysAgo(payAgo)), 'transfer', true);
      else if (payAgo > -20 && R.chance(0.3) && c > 1) await recordInvoicePayment(db, uid, inv.id, Math.round(amount * 0.5), ymd(daysAgo(Math.max(1, issuedAgo - termDays))), 'transfer', true);
      return inv;
    };
    for (let m = 5; m >= 0; m--) {
      const ago = m * 30 + 3;
      await bill(0, 640000, ago, `Maintenance CVC — mois ${6 - m}`, C.hotel, null);
      await bill(1, 420000, ago, `Facility management — mois ${6 - m}`, C.clinic, null);
      if (m <= 5) await bill(2, 210000, ago, `Maintenance groupes — mois ${6 - m}`, C.usine, null);
      for (let k = 0; k < R.int(4, 7); k++) await bill(R.int(8, 19), 45000 * R.int(1, 3), ago - R.int(0, 25), 'Dépannage électrique', null, null, 15);
    }
    // projects billed at milestones
    await bill(0, 2850000, 108, 'Acompte 30 % — installation annexe', C.hotelInst, P.hotelInst); await bill(0, 2850000, 44, 'Situation 2 — installation annexe', C.hotelInst, P.hotelInst);
    await bill(2, 1260000, 88, 'Acompte — rénovation électrique', C.usineElec, P.usineElec); await bill(2, 1260000, 38, 'Situation 2 — rénovation électrique', C.usineElec, P.usineElec);
    await bill(4, 1450000, 78, 'Audit énergétique — solde', C.bahia, P.bahia); await bill(3, 3100000, 82, 'Climatisation siège — solde', C.banque, P.banque);
    await bill(1, 900000, 18, 'Remise à niveau groupes — acompte', C.clinic, P.clinic); await bill(6, 490000, 14, 'Audit énergétique — acompte', C.sahel, P.sahel);
    await bill(7, 1600000, 97, 'Démarrage facility management', null, P.pins);
    // ---- costs: payroll, rent, vehicles, insurance, tax; cash balance recorded 6 months ago ----
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'balance', 2600000, 'transfer', 'BNA + CPA', 'Solde bancaire consolidé', $1, $2, true)`, [iso(daysAgo(182, 8)), uid]);
    const exp = async (cat: string, desc: string, amount: number, ago: number, recurring: string | null, paid = true, due: number | null = null) => {
      const e = await one(db, `INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, paid_at, payment_method, recurring, due_date, created_by, dedupe_key, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,'DZD',$5,$6,$7,$8,$9,$10, true) RETURNING id`,
        [iso(daysAgo(ago)), cat, desc, amount, paid ? iso(daysAgo(ago)) : null, paid ? 'transfer' : null, recurring, due === null ? null : ymd(daysAgo(due)), uid, `seed:${desc}:${ago}`]);
      if (paid) await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, 'transfer', $2, 'expense', $3, $4, $5, true)`, [amount, desc, e.id, iso(daysAgo(ago)), uid]);
    };
    for (let m = 5; m >= 0; m--) {
      const base = m * 30;
      await exp('wages', 'Salaires et charges sociales', 2150000, base + 2, 'monthly');
      await exp('rent', 'Loyer bureaux et dépôt', 320000, base + 28, 'monthly');
      await exp('transport', 'Carburant et entretien véhicules', 260000 + R.int(0, 40000), base + 15, 'monthly');
      await exp('software', 'Logiciels et télécoms', 48000, base + 20, 'monthly');
      await exp('subcontracting', 'Sous-traitance ponctuelle', 150000 + R.int(0, 150000), base + 10, null);
    }
    await exp('insurance', 'Assurance flotte et RC pro (trimestre)', 380000, 95, null);
    // upcoming obligations: next payroll, rent, quarterly tax, insurance
    await exp('taxes', 'Acompte IBS et G50 du trimestre', 1650000, -12, null, false, -12);
    await exp('other', 'Assurance flotte et RC pro (trimestre)', 380000, -5, null, false, -5);
    // ---- CRM: leads (energy audits in demand), interactions ----
    const lead = async (company: string, stage: string, value: number, s: number, owner: string, createdAgo: number, close: number) => db.query(`INSERT INTO leads (tenant_id, company, contact_name, stage, value, service_id, owner_employee_id, expected_close, source, created_at, updated_at, lost_reason, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10, true)`,
      [company, 'Responsable technique', stage, value, svc[s], emp[owner], ymd(daysAgo(close)), R.pick(['recommandation', 'salon', 'site web', 'appel d’offres']), iso(daysAgo(createdAgo)), stage === 'lost' ? 'Prix jugé trop élevé' : null]);
    for (const [c, st, v, s, o, cr, cl] of [['Hôtel Marriott-like Constantine', 'proposal', 1200000, 3, 'Nassim O.', 20, -15], ['Usine Agroalimentaire Boufarik', 'qualified', 950000, 3, 'Rym K.', 35, -30], ['Clinique Dentaire Ben Aknoun', 'new', 420000, 3, 'Rym K.', 8, -45],
      ['Groupe Scolaire El Feth', 'negotiation', 3800000, 1, 'Yacine D.', 50, -10], ['Mairie de Bordj El Kiffan', 'proposal', 2100000, 5, 'Yacine D.', 40, -25], ['Bureaux Tour Atlantis', 'qualified', 780000, 3, 'Nassim O.', 15, -40],
      ['Pharmacie Grossiste Rouiba', 'new', 350000, 3, 'Lamia T.', 6, -50], ['Hôtel Les Andalouses', 'won', 1100000, 3, 'Nassim O.', 70, 30], ['Data center Hydra', 'lost', 6400000, 5, 'Yacine D.', 130, 60],
      ['Résidence Les Jardins', 'won', 720000, 0, 'Rym K.', 150, 100], ['Usine Plastique Reghaia', 'lost', 900000, 2, 'Rym K.', 160, 120], ['Laboratoire Analyses Kouba', 'qualified', 520000, 3, 'Lamia T.', 25, -20]] as const)
      await lead(c, st, v, s, o, cr, cl);
    for (let i = 0; i < 26; i++) await db.query(`INSERT INTO interactions (tenant_id, customer_id, kind, summary, occurred_at, by_user_id, synthetic) VALUES (app_tenant(), $1, $2, $3, $4, $5, true)`,
      [cli[R.int(0, 9)], R.pick(['call', 'meeting', 'email', 'visit']), R.pick(['Point mensuel maintenance', 'Relance facture en retard', 'Présentation offre audit énergétique', 'Visite technique', 'Réclamation intervention tardive']), iso(daysAgo(R.int(1, 170))), uid]);
    // ---- people: critical processes and key-person dependency ----
    const proc = async (name: string, d: string, crit: number, ownerName: string, backups: string[], s: number | null = null) => db.query(`INSERT INTO business_processes (tenant_id, name, department_id, criticality, owner_employee_id, backup_employee_ids, supplier_id, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6, true)`,
      [name, dept[d], crit, emp[ownerName], backups.map((b) => emp[b]), s === null ? null : sup[s]]);
    await proc('Diagnostic et réparation des groupes électrogènes', 'Opérations', 4, 'Mourad S.', []);
    await proc('Approvisionnement compresseurs et tableaux électriques', 'Achats', 4, 'Khaled B.', ['Farid M.'], 0);
    await proc('Facturation mensuelle des contrats', 'Finance', 4, 'Hakim B.', ['Samia L.']);
    await proc('Planification des interventions', 'Opérations', 4, 'Farid M.', ['Amina C.']);
    await proc('Réponse aux appels d’offres', 'Commercial', 3, 'Yacine D.', ['Rym K.']);
    // ---- strategic objectives ----
    const H2 = { s: `${today().getUTCFullYear()}-07-01`, e: `${today().getUTCFullYear()}-12-31` };
    await db.query(`INSERT INTO objectives (tenant_id, title, metric, target_value, baseline_value, period_start, period_end, department_id, owner_employee_id, synthetic) VALUES
      (app_tenant(), 'Chiffre d’affaires facturé S2 : 30 M DZD', 'revenue', 30000000, 0, $1, $2, $3, $4, true),
      (app_tenant(), 'Encaissements S2 : 26 M DZD', 'collected_cash', 26000000, 0, $1, $2, $5, $6, true),
      (app_tenant(), '85 % des projets livrés à temps', 'project_on_time_pct', 85, 70, $1, $2, $7, $8, true)`,
      [H2.s, H2.e, dept['Direction'], emp['Karim A.'], dept['Finance'], emp['Samia L.'], dept['Opérations'], emp['Farid M.']]);
    // ---- tasks across departments, including missed-task patterns ----
    const mk = async (title: string, who: string, dueAgo: number, status: string, extra: Record<string, unknown> = {}) => {
      const t = await createTask(db, { title, assigneeEmployeeId: emp[who], dueAt: iso(daysAgo(dueAgo, 17)), priority: (extra.priority as any) ?? 'medium', expectedOutcome: (extra.outcome as string) ?? null, projectId: (extra.project as string) ?? null }, { userId: uid, aiJobId: null });
      if (status === 'completed') { await db.query(`UPDATE tasks SET status = 'completed', completed_at = $2, completion_evidence = $3 WHERE id = $1`, [t.id, iso(daysAgo(dueAgo + 1, 15)), extra.evidence ?? 'Fait, compte rendu dans le dossier client']); await taskEvent(db, t, 'status_changed', { userId: uid }, 'assigned', 'completed'); }
      if (status === 'in_progress') { await db.query(`UPDATE tasks SET status = 'in_progress' WHERE id = $1`, [t.id]); await taskEvent(db, t, 'status_changed', { userId: uid }, 'assigned', 'in_progress'); }
      if (status === 'blocked') { await db.query(`UPDATE tasks SET status = 'blocked', blocker = $2 WHERE id = $1`, [t.id, extra.blocker]); await taskEvent(db, t, 'status_changed', { userId: uid }, 'assigned', 'blocked', { blocker: extra.blocker }); }
      if (status === 'cancelled') { await db.query(`UPDATE tasks SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [t.id]); await taskEvent(db, t, 'status_changed', { userId: uid }, 'assigned', 'cancelled'); }
      if (extra.reassignFrom) { await taskEvent(db, t, 'reassigned', { userId: uid }, null, null, { from: emp[extra.reassignFrom as string], to: emp[who] }); }
      return t;
    };
    await mk('Relancer les factures échues de plus de 30 jours', 'Hakim B.', -2, 'in_progress', { priority: 'high', outcome: 'Promesses de paiement datées' });
    await mk('Préparer le dossier de renouvellement contrat hôtels', 'Nassim O.', -10, 'assigned', { priority: 'high' });
    await mk('Livrer les tableaux TGBT à l’usine', 'Khaled B.', -3, 'blocked', { blocker: 'Fournisseur Froid Industriel Import : livraison repoussée de 3 semaines', project: P.usineElec });
    await mk('Mise en service CVC annexe hôtel', 'Bilal R.', -6, 'in_progress', { project: P.hotelInst });
    await mk('Rapport audit énergétique Hôtel Sahel', 'Selma H.', -20, 'in_progress', { project: P.sahel });
    await mk('Devis audit énergétique Usine Boufarik', 'Rym K.', 9, 'completed');
    await mk('Planning des visites préventives janvier', 'Farid M.', 4, 'completed');
    await mk('Mise à jour du registre des habilitations électriques', 'Nadia F.', 15, 'completed');
    await mk('Inventaire du stock de pièces', 'Khaled B.', 8, 'cancelled');
    await mk('Contrôle sécurité nacelle', 'Sid Ali K.', -4, 'assigned', { reassignFrom: 'Riad N.' });
    await mk('Former un second technicien au diagnostic groupes', 'Mourad S.', -25, 'assigned', { priority: 'high', outcome: 'Kamel H. capable d’intervenir seul' });
    // missed patterns (rolling 30 days): Omar Z. 2 → no escalation; Bilal R. 3 → orange; Kamel H. 5 → red
    for (const [who, n] of [['Omar Z.', 2], ['Bilal R.', 3], ['Kamel H.', 5]] as const) for (let i = 0; i < n; i++) await mk(`Rapport d’intervention n°${i + 1} (${who})`, who, 3 + i * 4, 'assigned', { outcome: 'Rapport signé par le client' });
    await mk('Rapport d’intervention annulé (client fermé)', 'Kamel H.', 6, 'cancelled');
    await evaluateDeadlines(db);
    return { invoices };
  });
  return { owner, stats };
}

/** Upload the contract file through the real intake endpoint and import it. */
export async function uploadSmeContract(app: any, call: Api, owner: Session) {
  const boundary = '----persona' + Date.now();
  const contract = `CONTRAT DE MAINTENANCE MULTI-TECHNIQUE\nEntre les parties : Clinique Les Oliviers (le client) et Demo Atlas Services SPA (le prestataire).\nObjet : maintenance préventive et curative des installations CVC, électriques et groupes électrogènes.\nMontant mensuel : 420 000 DZD HT.\nDurée : 12 mois.\nDate d'échéance du contrat : ${ymd(new Date(today().getTime() + 38 * DAY)).split('-').reverse().join('/')}. Renouvellement par avenant ; préavis de 30 jours avant l'échéance.\nFait à Alger, en deux exemplaires.\n`;
  const payload = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="Contrat_maintenance_Clinique_Les_Oliviers.txt"\r\nContent-Type: text/plain\r\n\r\n`), Buffer.from(contract), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const r = await app.inject({ method: 'POST', url: '/api/intake/files', headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrf, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload });
  if (r.statusCode >= 300) throw new Error(`upload failed ${r.statusCode} ${r.body}`);
  await drain(200);
  for (const f of JSON.parse(r.body).files ?? []) {
    const d = (await call(owner, 'GET', `/api/intake/files/${f.id}`)).body;
    if (['ready_to_import', 'needs_review'].includes(d.status)) await call(owner, 'POST', `/api/intake/files/${f.id}/import`, {}).catch((e) => console.warn('contract import:', e.message));
  }
  await drain(200);
}

export async function smeVolumes(db: Db) {
  return (await many(db, `SELECT (SELECT count(*) FROM employees)::int AS employees, (SELECT count(*) FROM customers)::int AS clients, (SELECT count(*) FROM contracts)::int AS contracts, (SELECT count(*) FROM projects)::int AS projects,
    (SELECT count(*) FROM invoices)::int AS invoices, (SELECT count(*) FROM invoice_payments)::int AS payments, (SELECT count(*) FROM expenses)::int AS expenses, (SELECT count(*) FROM leads)::int AS leads,
    (SELECT count(*) FROM tasks)::int AS tasks, (SELECT count(*) FROM accountability_warnings)::int AS warnings, (SELECT count(*) FROM documents)::int AS documents, (SELECT count(*) FROM document_deadlines)::int AS deadlines`))[0];
}
