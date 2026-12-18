import { type Db, many } from '../db/pool.js';

export type NotificationType = 'ai_alert' | 'task' | 'approval' | 'integration' | 'data_processing' | 'strategy' | 'system' | 'accountability' | 'risk';

export interface NotifyInput {
  tenantId: string;
  type: NotificationType;
  severity?: 'info' | 'warning' | 'orange' | 'red' | 'critical';
  title: string;
  body?: string;
  sourceType?: string;
  sourceId?: string;
  link?: string;
  dedupeKey?: string;
}

/**
 * Resolve recipients holding `permission` (role permission, '*' or module wildcard) — the recipient
 * must be able to access the source. Extra explicit user ids are included only if they are active members.
 */
export async function recipientsWith(db: Db, permission: string, extraUserIds: string[] = []): Promise<string[]> {
  const [mod] = permission.split(':');
  const rows = await many(db,
    `SELECT DISTINCT m.user_id FROM memberships m JOIN roles r ON r.id = m.role_id
      WHERE m.tenant_id = app_tenant() AND m.status = 'active'
        AND (r.permissions && ARRAY['*', $1, $2]::text[] OR m.user_id = ANY($3::uuid[]))`,
    [permission, `${mod}:*`, extraUserIds]);
  return rows.map((r) => r.user_id);
}

export async function notify(db: Db, userIds: string[], n: NotifyInput) {
  const muted = await many(db, `SELECT user_id FROM notification_preferences WHERE $1 = ANY(muted_types)`, [n.type]);
  const mutedSet = new Set(muted.map((m) => m.user_id));
  let created = 0;
  for (const uid of new Set(userIds)) {
    // Critical/red/orange alerts cannot be muted.
    if (mutedSet.has(uid) && !['critical', 'red', 'orange'].includes(n.severity ?? 'info')) continue;
    const r = await db.query(
      `INSERT INTO notifications (tenant_id, recipient_user_id, type, severity, title, body, source_type, source_id, link, dedupe_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING`,
      [n.tenantId, uid, n.type, n.severity ?? 'info', n.title, n.body ?? null, n.sourceType ?? null, n.sourceId ?? null, n.link ?? null, n.dedupeKey ?? null]);
    created += r.rowCount ?? 0;
  }
  return created;
}
