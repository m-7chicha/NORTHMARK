import type { Tone } from './primitives';

/**
 * Plain-language labels and tones for every backend status. Screens never show raw enum values.
 * Unknown values fall back to a humanised string with a neutral tone.
 */
const MAP: Record<string, Record<string, [string, Tone]>> = {
  order: { new: ['New — to confirm', 'info'], confirmed: ['Confirmed', 'primary'], preparing: ['Being prepared', 'primary'], shipped: ['Shipped', 'info'], delivered: ['Delivered', 'success'], cancelled: ['Cancelled', 'neutral'], returned: ['Returned', 'warning'] },
  payment: { unpaid: ['Not paid', 'neutral'], pending_collection: ['To collect (COD)', 'warning'], collected: ['Collected by courier', 'info'], paid: ['Paid', 'success'], refunded: ['Refunded', 'neutral'] },
  shipment: { pending: ['Waiting', 'neutral'], in_transit: ['In transit', 'info'], delivered: ['Delivered', 'success'], failed: ['Failed', 'critical'], returned: ['Returned', 'warning'] },
  settlement: { open: ['Waiting for money', 'warning'], reconciled: ['Reconciled', 'success'], discrepancy: ['Amounts differ', 'critical'] },
  purchase: { draft: ['Draft', 'neutral'], ordered: ['Ordered', 'info'], partially_received: ['Partly received', 'warning'], received: ['Received', 'success'], cancelled: ['Cancelled', 'neutral'] },
  invoice: { draft: ['Draft', 'neutral'], issued: ['Issued', 'info'], partially_paid: ['Partly paid', 'warning'], paid: ['Paid', 'success'], cancelled: ['Cancelled', 'neutral'] },
  project: { planned: ['Planned', 'neutral'], active: ['In progress', 'primary'], on_hold: ['On hold', 'warning'], completed: ['Completed', 'success'], cancelled: ['Cancelled', 'neutral'] },
  schedule: { on_track: ['On track', 'success'], late: ['Behind schedule', 'critical'], blocked: ['Blocked', 'warning'], done: ['Done', 'success'] },
  lead: { new: ['New', 'info'], qualified: ['Qualified', 'primary'], proposal: ['Proposal sent', 'primary'], negotiation: ['Negotiating', 'warning'], won: ['Won', 'success'], lost: ['Lost', 'neutral'] },
  contract: { draft: ['Draft', 'neutral'], active: ['Active', 'success'], expired: ['Ended', 'neutral'], terminated: ['Terminated', 'neutral'], renewed: ['Renewed', 'success'] },
  plan: { draft: ['Draft', 'neutral'], awaiting_approval: ['Waiting for approval', 'warning'], approved: ['Approved', 'success'], running: ['Running', 'primary'], completed: ['Completed', 'success'], cancelled: ['Cancelled', 'neutral'] },
  content: { draft: ['Draft', 'neutral'], approved: ['Approved', 'success'], scheduled: ['Scheduled', 'info'], published: ['Published', 'success'], discarded: ['Discarded', 'neutral'] },
  risk: { new: ['New', 'info'], under_review: ['Under review', 'primary'], action_required: ['Action required', 'warning'], monitoring: ['Monitoring', 'info'], resolved: ['Resolved', 'success'], dismissed: ['Dismissed', 'neutral'] },
  deadline: { needs_verification: ['Check this date', 'warning'], confirmed: ['Confirmed', 'success'], dismissed: ['Dismissed', 'neutral'], done: ['Done', 'success'] },
  file: {
    received: ['Uploaded', 'neutral'], security_check: ['Reading', 'info'], format_detection: ['Reading', 'info'], extracting: ['Reading', 'info'],
    classifying: ['Understanding', 'info'], validating: ['Organizing', 'info'], needs_review: ['Needs your review', 'warning'], ready_to_import: ['Ready to add', 'primary'],
    imported: ['Added to your data', 'success'], failed: ['Could not be read', 'critical'], rejected: ['Not used', 'neutral'],
  },
  opportunity: {
    new: ['New', 'growth'], under_review: ['Being reviewed', 'info'], accepted: ['Accepted', 'primary'], rejected: ['Dismissed', 'neutral'], converted_to_strategy: ['Has a plan', 'primary'],
    in_progress: ['In progress', 'info'], completed: ['Completed', 'success'], evaluated: ['Results measured', 'success'],
  },
  strategy: {
    draft: ['Draft', 'neutral'], awaiting_approval: ['Waiting for approval', 'warning'], approved: ['Approved', 'primary'], in_progress: ['In progress', 'info'],
    paused: ['Paused', 'neutral'], completed: ['Completed', 'success'], evaluated: ['Results measured', 'success'], cancelled: ['Cancelled', 'neutral'],
  },
  task: {
    backlog: ['Not assigned', 'neutral'], assigned: ['To do', 'info'], accepted: ['Accepted', 'info'], in_progress: ['In progress', 'primary'], blocked: ['Blocked', 'warning'],
    submitted_for_review: ['Waiting for check', 'info'], completed: ['Done', 'success'], overdue: ['Overdue', 'warning'], missed: ['Missed', 'critical'], cancelled: ['Cancelled', 'neutral'],
  },
  approval: { pending: ['Waiting for decision', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'critical'], expired: ['Expired', 'neutral'], cancelled: ['Withdrawn', 'neutral'] },
  action: {
    prepared: ['Prepared', 'neutral'], pending_approval: ['Waiting for approval', 'warning'], approved: ['Ready to run', 'primary'], running: ['Running', 'info'],
    completed: ['Done', 'success'], failed: ['Failed', 'critical'], rejected: ['Rejected', 'neutral'], cancelled: ['Cancelled', 'neutral'],
  },
  connection: { pending_authorization: ['Waiting for sign-in', 'warning'], connected: ['Connected', 'success'], syncing: ['Updating', 'info'], error: ['Needs attention', 'critical'], expired: ['Reconnect needed', 'warning'], revoked: ['Disconnected', 'neutral'] },
  job: { queued: ['Queued', 'neutral'], running: ['Working', 'info'], awaiting_approval: ['Waiting for approval', 'warning'], succeeded: ['Finished', 'success'], failed: ['Failed', 'critical'], denied: ['Not permitted', 'warning'], dead: ['Stopped', 'critical'] },
  warning: { open: ['Open', 'warning'], acknowledged: ['Being handled', 'info'], resolved: ['Resolved', 'success'] },
  dataset: { pending: ['Pending', 'neutral'], importing: ['Adding', 'info'], imported: ['Added', 'success'], partially_imported: ['Partly added', 'warning'], failed: ['Failed', 'critical'], rolled_back: ['Removed', 'neutral'] },
  record: { pending: ['Will be added', 'primary'], accepted: ['Will be added', 'primary'], rejected: ['Excluded', 'neutral'], imported: ['Added', 'success'], duplicate: ['Already in your data', 'neutral'], invalid: ['Needs a fix', 'critical'] },
  evidence: { verified_internal: ['Your records', 'success'], calculated: ['Calculated', 'info'], external_sourced: ['Public source', 'info'], ai_estimate: ['Estimate', 'warning'], hypothesis: ['Hypothesis', 'warning'], unknown: ['Not enough data', 'neutral'] },
  member: { active: ['Active', 'success'], invited: ['Invited', 'info'], suspended: ['Suspended', 'neutral'] },
  employee: { active: ['Active', 'success'], on_leave: ['On leave', 'info'], inactive: ['Inactive', 'neutral'] },
};

export const humanize = (v: string) => v.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function status(kind: keyof typeof MAP, value: string | null | undefined): { label: string; tone: Tone } {
  if (!value) return { label: '—', tone: 'neutral' };
  const m = MAP[kind]?.[value];
  return m ? { label: m[0], tone: m[1] } : { label: humanize(value), tone: 'neutral' };
}

/** File processing stages shown to users, mapped from real pipeline statuses (never simulated). */
export const FILE_STAGES = ['Uploading', 'Reading', 'Understanding', 'Organizing', 'Reviewing', 'Completed'] as const;
export function fileStageIndex(s: string): number {
  return ({ received: 1, security_check: 1, format_detection: 1, extracting: 1, classifying: 2, validating: 3, needs_review: 4, ready_to_import: 4, imported: 5 } as Record<string, number>)[s] ?? -1;
}
export const FILE_PROCESSING = new Set(['received', 'security_check', 'format_detection', 'extracting', 'classifying', 'validating']);

/** Growth Path stage for an opportunity or strategy status. */
export const GROWTH_STAGES = ['Discover', 'Understand', 'Plan', 'Approve', 'Execute', 'Measure'] as const;
export function growthStage(o: { status?: string } | null, s?: { status?: string } | null): number {
  if (s?.status) return ({ draft: 2, awaiting_approval: 3, approved: 3, in_progress: 4, paused: 4, completed: 5, evaluated: 5, cancelled: 2 } as Record<string, number>)[s.status] ?? 2;
  return ({ new: 0, under_review: 1, accepted: 1, rejected: 1, converted_to_strategy: 2, in_progress: 4, completed: 5, evaluated: 5 } as Record<string, number>)[o?.status ?? 'new'] ?? 0;
}
