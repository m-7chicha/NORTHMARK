/**
 * Create (or reset and re-create) the three IGNITE 3 persona workspaces. Development only.
 *   npm run personas            # all three
 *   npm run personas -- shop    # one: shop | ecom | sme
 * Credentials are written to DEV_ACCOUNTS.local.md at the repository root (git-ignored).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from '../../app.js';
import { drain } from '../../core/queue.js';
import { pool } from '../../db/pool.js';
import { evaluateRisks } from '../../risk/engine.js';
import { api, inTenant, resetPersona, type Session } from './common.js';
import { SHOP, seedShop, shopVolumes } from './shop.js';
import { ECOM, ecomVolumes, seedEcom } from './ecom.js';
import { SME, seedSme, smeVolumes, uploadSmeContract } from './sme.js';

const which = process.argv[2] ?? 'all';
const app = await buildApp();
const call = api(app);
const report: string[] = [];

async function finish(name: string, owner: Session, volumes: (db: any) => Promise<unknown>) {
  await drain(2000);
  const risks = await inTenant(owner, (db) => evaluateRisks(db, owner.userId));
  await call(owner, 'POST', '/api/ai/jobs', { taskType: 'discover_opportunities' }).catch((e) => console.warn(`${name}: opportunity discovery not started — ${e.message}`));
  await drain(500);
  const v = await inTenant(owner, volumes);
  const r = await inTenant(owner, (db) => db.query(`SELECT severity, title FROM risks WHERE status NOT IN ('resolved','dismissed') ORDER BY score DESC NULLS FIRST`)).then((x) => x.rows);
  console.log(`\n${name}: ${JSON.stringify(v)}\n  risks: ${r.map((x) => `[${x.severity}] ${x.title}`).join('\n         ')}\n  run: ${JSON.stringify(risks.stats)}`);
  report.push(`${name}: ${JSON.stringify(v)}`);
}

const t0 = Date.now();
if (which === 'all' || which === 'shop') {
  await resetPersona([SHOP.email, SHOP.staffEmail]);
  const { owner } = await seedShop(call);
  await finish('Physical Shop — Demo Corner Market', owner, shopVolumes);
}
if (which === 'all' || which === 'ecom') {
  await resetPersona([ECOM.email, ECOM.opsEmail, ECOM.mkEmail]);
  const { owner } = await seedEcom(call);
  await finish('E-commerce — Demo Nova Store', owner, ecomVolumes);
}
if (which === 'all' || which === 'sme') {
  await resetPersona([SME.email, ...SME.users.map((u) => u.email)]);
  const { owner } = await seedSme(call);
  await uploadSmeContract(app, call, owner);
  await finish('General SME — Demo Atlas Services', owner, smeVolumes);
}
console.log(`\nDone in ${Math.round((Date.now() - t0) / 1000)} s`);

const file = resolve(process.cwd(), '..', 'DEV_ACCOUNTS.local.md');
const section = `## IGNITE 3 persona accounts (synthetic data, development only)
| Profile | Email | Password | Role |
|---|---|---|---|
| Physical Shop | ${SHOP.email} | ${SHOP.password} | Owner |
| Physical Shop | ${SHOP.staffEmail} | ${SHOP.staffPassword} | Employee (own tasks only) |
| E-commerce | ${ECOM.email} | ${ECOM.password} | Owner |
| E-commerce | ${ECOM.opsEmail} | ${ECOM.opsPassword} | Manager (operations) |
| E-commerce | ${ECOM.mkEmail} | ${ECOM.mkPassword} | Analyst (marketing) |
| General SME | ${SME.email} | ${SME.password} | Owner / CEO |
${SME.users.map((u) => `| General SME | ${u.email} | ${u.password} | ${u.role.replace('_', ' ')} (${u.name}) |`).join('\n')}
`;
const prev = existsSync(file) ? readFileSync(file, 'utf8').replace(/## IGNITE 3 persona accounts[\s\S]*?(?=\n## |$)/, '').trim() : '# Local development accounts (git-ignored)';
writeFileSync(file, `${prev}\n\n${section}`);
await app.close();
await pool.end();
