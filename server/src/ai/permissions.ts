import { type Db, many } from '../db/pool.js';
import { audit } from '../core/audit.js';
import { type Ctx, hasPerm } from '../core/context.js';
import { type AiLevel, moduleById } from '../core/registry.js';

export class AiPermissionDenied extends Error {
  constructor(public check: PermissionCheck) { super(`AI permission denied: ${check.specialist} needs ${check.level} on ${check.module} (${check.reason})`); }
}

export interface PermissionCheck { specialist: string; module: string; level: AiLevel; allowed: boolean; reason: string; at: string }

/** Human permission an acting user must hold for the AI to act at this level on their behalf. */
export function userPermsForLevel(module: string, level: AiLevel): string[] {
  const m = moduleById(module);
  const has = (p: string) => m?.permissions.includes(p);
  switch (level) {
    case 'read': case 'analyze': case 'research': return [`${module}:read`];
    case 'prepare': return has('prepare') ? [`${module}:prepare`] : has('write') ? [`${module}:write`] : [`${module}:read`];
    case 'write': return [has('write') ? `${module}:write` : `${module}:manage`];
    case 'execute': return ['execution:execute'];
    case 'administer': return ['admin:manage'];
  }
}

/** Granted AI levels for a specialist on a module: explicit grants (specialist-specific ∪ '*'), or full access when the owner enabled it. */
export async function grantedLevels(db: Db, specialist: string, module: string, settings: any): Promise<Set<AiLevel>> {
  const mod = moduleById(module);
  if (!mod) return new Set();
  if (settings?.ai?.fullAccess) return new Set(mod.aiLevels);
  const rows = await many(db, `SELECT levels FROM ai_grants WHERE module_id = $1 AND specialist_id IN ($2, '*')`, [module, specialist]);
  return new Set(rows.flatMap((r) => r.levels).filter((l: AiLevel) => mod.aiLevels.includes(l)));
}

/**
 * Permission gate evaluated at run time for every AI tool call and before every write.
 * Effective permission = module enabled ∧ AI grant ∧ (acting user's own authority, when a user triggered the job).
 */
export class AiGate {
  checks: PermissionCheck[] = [];
  constructor(public db: Db, public job: { id: string; tenantId: string; specialist: string; actor: Ctx | null; settings: any; enabledModules: Set<string> }) {}

  async check(module: string, level: AiLevel, toolId: string, args?: unknown): Promise<PermissionCheck> {
    let reason = 'granted';
    let allowed = true;
    const mod = moduleById(module);
    if (!mod) { allowed = false; reason = 'unknown module'; }
    else if (!this.job.enabledModules.has(module)) { allowed = false; reason = 'module disabled for company'; }
    else if (!mod.aiLevels.includes(level)) { allowed = false; reason = `level ${level} not available on module`; }
    else {
      const levels = await grantedLevels(this.db, this.job.specialist, module, this.job.settings);
      if (!levels.has(level)) { allowed = false; reason = 'no AI grant for this level'; }
      else if (this.job.actor && !userPermsForLevel(module, level).some((p) => hasPerm(this.job.actor!, p))) {
        allowed = false; reason = 'acting user lacks this authority';
      }
    }
    const c: PermissionCheck = { specialist: this.job.specialist, module, level, allowed, reason, at: new Date().toISOString() };
    this.checks.push(c);
    await this.db.query(`INSERT INTO ai_tool_calls (tenant_id, ai_job_id, tool_id, module_id, level, allowed, reason, args) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7)`,
      [this.job.id, toolId, module, level, allowed, reason, args === undefined ? null : JSON.stringify(args).slice(0, 4000)]);
    if (!allowed) {
      await audit(this.db, { tenantId: this.job.tenantId, actorType: 'ai', actorUserId: this.job.actor?.userId, aiJobId: this.job.id, action: `ai.${toolId}`, targetType: 'module', targetId: module, permission: `ai:${level}`, outcome: 'denied', after: { reason } });
    }
    return c;
  }

  async require(module: string, level: AiLevel, toolId: string, args?: unknown) {
    const c = await this.check(module, level, toolId, args);
    if (!c.allowed) throw new AiPermissionDenied(c);
  }
}
