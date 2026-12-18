import type { Entity } from '../intake/mapping.js';

/** Shared connector contract (spec §8). Provider payload logic stays inside connectors; domain modules see canonical rows only. */
export interface ConnectorCredentials { accessToken: string; refreshToken?: string; expiresAt?: string; account: string; scopes: string[] }
export interface CanonicalBatch { entity: Entity; rows: Record<string, unknown>[] }
export interface SyncResult { batches: CanonicalBatch[]; cursor: Record<string, unknown> }
export interface ActionResult { ok: boolean; providerConfirmation?: unknown; rollback?: unknown; error?: string }

export interface ConnectorDef {
  id: string;
  name: string;
  category: 'accounting' | 'pos' | 'ecommerce' | 'marketplace' | 'social_ads' | 'crm' | 'inventory' | 'email_calendar' | 'storage' | 'research' | 'files';
  editions: string[] | '*';
  modules: string[];
  authMethod: 'oauth2' | 'file_upload' | 'api_key' | 'sandbox';
  scopes: string[];
  dataTypes: Entity[];
  capabilities: { read: boolean; write: boolean; webhooks: boolean };
  rateLimit: string;
  syncStrategy: string;
  mappingVersion: string;
  /** Why the connector cannot be used right now (missing platform config), or null when ready. */
  configured(): string | null;

  connect?(a: { state: string; redirectUri: string; account: string }): { authorizeUrl: string };
  completeAuthorization?(a: { query: Record<string, string>; redirectUri: string }): Promise<ConnectorCredentials>;
  validateConnection?(c: ConnectorCredentials): Promise<{ ok: boolean; error?: string }>;
  getAvailableResources?(c: ConnectorCredentials): Promise<{ type: string; count: number | null }[]>;
  getGrantedScopes?(c: ConnectorCredentials): Promise<string[]>;
  fetchInitialData?(c: ConnectorCredentials, cursor: Record<string, unknown>): Promise<SyncResult>;
  fetchIncrementalData?(c: ConnectorCredentials, cursor: Record<string, unknown>): Promise<SyncResult>;
  /** `url` is the exact public notification URL (some providers sign it together with the body). */
  verifyWebhook?(rawBody: Buffer, headers: Record<string, string | string[] | undefined>, url?: string): boolean;
  /** Provider event id (idempotency) and topic for a verified webhook. */
  webhookEvent?(headers: Record<string, string | string[] | undefined>, payload: any): { id: string; topic: string };
  /** When true, a webhook only signals change and triggers an incremental sync instead of carrying records. */
  webhookTriggersSync?: boolean;
  receiveWebhook?(topic: string, payload: any): CanonicalBatch[];
  mapToCanonicalSchema?(resource: string, payload: any): CanonicalBatch[];
  validatePayload?(resource: string, payload: any): string[];
  writeApprovedAction?(c: ConnectorCredentials, action: { kind: string; payload: any }): Promise<ActionResult>;
  refreshCredentials?(c: ConnectorCredentials): Promise<ConnectorCredentials>;
  disconnect?(c: ConnectorCredentials): Promise<{ revoked: boolean; error?: string }>;
  /** Sandbox/native connectors write their records directly (orders, ad metrics, shipments) inside the sync transaction. */
  syncNative?(db: import('../db/pool.js').Db, conn: any): Promise<{ created: Record<string, number>; note: string }>;
}

export class ConnectorAuthError extends Error {}
