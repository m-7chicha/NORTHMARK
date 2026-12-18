import { z } from 'zod';
import type { Db } from '../db/pool.js';
import { DEFAULT_TENANT_SETTINGS } from '../core/registry.js';
import { loadCtx } from '../core/context.js';
import { DOMAINS, type Classification } from '../intake/classify.js';
import { ENTITIES, mapHeaders, SCHEMAS, type Entity } from '../intake/mapping.js';
import type { Extraction } from '../intake/parsers.js';
import { AiGate } from './permissions.js';
import { getProvider } from './provider.js';
import { createAiJob } from './orchestrator.js';

const Output = z.object({
  domain: z.enum(DOMAINS),
  docType: z.string().max(60),
  targetEntity: z.enum([...ENTITIES, 'none'] as unknown as [string, ...string[]]),
  columnMapping: z.array(z.object({ header: z.string(), field: z.string() })).max(60),
  confidence: z.number().min(0).max(1),
  sensitive: z.boolean(),
  rationale: z.string().max(600),
});

/**
 * File Analyst refinement for low-confidence rule classifications. Runs only when the file may be used
 * for AI analysis and the File Analyst holds Analyze on intake within the uploader's authority. Any
 * failure or missing provider keeps the rules result, so uncertain files still go to human review.
 */
export async function refineClassificationWithAI(db: Db, a: { file: any; extraction: Extraction; rules: Classification; actorUserId: string }): Promise<Classification> {
  const p = getProvider();
  if (!p.available) return { ...a.rules, rationale: [...a.rules.rationale, `AI File Analyst not used: ${p.unavailableReason}`] };
  const actor = await loadCtx(db, a.actorUserId, a.file.tenant_id, 'intake').catch(() => null);
  if (!actor) return a.rules;
  const job = await createAiJob(db, actor, a.file.tenant_id, { taskType: 'classify_file', input: { fileId: a.file.id }, trigger: 'system' }).catch(() => null);
  if (!job) return { ...a.rules, rationale: [...a.rules.rationale, 'AI File Analyst skipped: AI usage limit reached'] };
  const gate = new AiGate(db, { id: job.id, tenantId: a.file.tenant_id, specialist: 'file_analyst', actor, settings: { ...DEFAULT_TENANT_SETTINGS, ...actor.settings }, enabledModules: actor.enabledModules });
  const allowed = (await gate.check('intake', 'analyze', 'intake.classify', { fileId: a.file.id })).allowed;
  const done = (status: string, output: unknown, error: string | null, usage = { inputTokens: 0, outputTokens: 0 }) =>
    db.query(`UPDATE ai_jobs SET status = $2, output = $3, error = $4, permission_checks = $5, usage = $6, started_at = now(), finished_at = now() WHERE id = $1`,
      [job.id, status, output ? JSON.stringify(output) : null, error, JSON.stringify(gate.checks), JSON.stringify(usage)]);
  if (!allowed) { await done('denied', null, 'File Analyst lacks Analyze permission on intake'); return { ...a.rules, rationale: [...a.rules.rationale, 'AI File Analyst not permitted'] }; }

  const sample = {
    fileName: a.file.original_name,
    tables: a.extraction.tables.slice(0, 3).map((t) => ({ name: t.name, headers: t.headers, sampleRows: t.rows.slice(0, 5) })),
    textExcerpt: a.extraction.text.slice(0, 6000),
    canonicalEntities: Object.fromEntries(ENTITIES.map((e) => [e, SCHEMAS[e].fields.map((f) => `${f.key}${f.required ? '*' : ''}`)])),
  };
  try {
    const r = await p.generate({
      system: 'You are the File Analyst of a business data platform. Classify uploaded business files into a business domain and, for tabular data, map columns to canonical fields. Be conservative: lower confidence when unsure.',
      instruction: 'Classify this file. For tables, choose the best canonical entity (or "none") and map source headers to its fields; required fields end with *. Only use headers that exist.',
      data: JSON.stringify(sample), schema: Output, maxTokens: 4000, effort: 'low',
    });
    await done('succeeded', r.output, null, r.usage);
    await db.query(`INSERT INTO usage_records (tenant_id, metric, quantity, ref_type, ref_id) VALUES (app_tenant(), 'ai_tokens', $2, 'ai_job', $1)`, [job.id, r.usage.inputTokens + r.usage.outputTokens]);
    const o = r.output;
    const entity = o.targetEntity !== 'none' ? (o.targetEntity as Entity) : null;
    let mapping = null; let tableIndex: number | null = null; let missing: string[] = [];
    if (entity && a.extraction.tables.length) {
      tableIndex = a.rules.tableIndex ?? 0;
      const headers = new Set(a.extraction.tables[tableIndex].headers);
      const fields = new Set(SCHEMAS[entity].fields.map((f) => f.key));
      mapping = Object.fromEntries(o.columnMapping.filter((m) => headers.has(m.header) && fields.has(m.field)).map((m) => [m.header, m.field]));
      // Validate AI mapping with the same deterministic rules used for human corrections.
      missing = SCHEMAS[entity].fields.filter((f) => f.required && !Object.values(mapping!).includes(f.key)).map((f) => f.key);
      if (!Object.keys(mapping).length) mapping = mapHeaders(entity, [...headers]).mapping;
    }
    return {
      domain: o.domain, docType: o.docType, targetEntity: missing.length ? null : entity, tableIndex, mapping, missingRequired: missing,
      confidence: Math.min(o.confidence, 0.95), sensitive: o.sensitive || a.rules.sensitive,
      classifier: `ai:${r.model}`, rationale: [...a.rules.rationale, `AI File Analyst: ${o.rationale}`],
    };
  } catch (e) {
    await done('failed', null, (e as Error).message);
    return { ...a.rules, rationale: [...a.rules.rationale, `AI File Analyst failed: ${(e as Error).message}`] };
  }
}
