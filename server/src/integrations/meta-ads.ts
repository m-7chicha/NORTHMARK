import { config } from '../config.js';
import { ConnectorAuthError, type CanonicalBatch, type ConnectorCredentials, type ConnectorDef, type SyncResult } from './contract.js';

/**
 * Meta Ads (Facebook/Instagram advertising) connector: OAuth, ad-account discovery, daily campaign
 * spend → canonical expenses (category Advertising) with impressions/clicks kept as source attributes.
 * Re-pulls the last 3 days on each sync because ad platforms restate recent spend.
 */
const graph = () => `https://graph.facebook.com/${config.meta.graphVersion}`;

async function g(c: ConnectorCredentials, pathOrUrl: string) {
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : `${graph()}${pathOrUrl}${pathOrUrl.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(c.accessToken)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const body = (await res.json().catch(() => ({}))) as any;
  if (res.status === 401 || body?.error?.code === 190) throw new ConnectorAuthError('Meta rejected the access token (expired or revoked)');
  if (res.status === 429 || [4, 17, 32, 613].includes(body?.error?.code)) throw new Error('Meta rate limit reached; will retry with backoff');
  if (!res.ok) throw new Error(`Meta API error ${res.status}: ${String(body?.error?.message ?? '').slice(0, 200)}`);
  return body;
}

export function mapInsights(rows: { account: { id: string; currency: string }; insight: any }[]): CanonicalBatch[] {
  return [{ entity: 'expense', rows: rows.filter((r) => Number(r.insight.spend) > 0).map(({ account, insight: i }) => ({
    occurred_at: new Date(`${i.date_start}T00:00:00Z`).toISOString(), amount: Number(i.spend), currency: account.currency,
    category: 'Advertising', description: `Meta Ads · ${i.campaign_name ?? i.campaign_id}`, supplier_name: 'Meta Platforms', branch: null,
    // Stable key per campaign-day so restated spend updates the record instead of duplicating it.
    _dedupe: `ex:meta:${account.id}:${i.campaign_id}:${i.date_start}`, _upsert: true,
    _attributes: { impressions: Number(i.impressions ?? 0), clicks: Number(i.clicks ?? 0), campaign_id: i.campaign_id, ad_account: account.id },
  })) }];
}

async function pull(c: ConnectorCredentials, cursor: Record<string, unknown>, incremental: boolean): Promise<SyncResult> {
  const until = new Date();
  const since = incremental && cursor.lastDate ? new Date(Date.parse(String(cursor.lastDate)) - 3 * 86400000) : new Date(until.getTime() - 365 * 86400000);
  const range = encodeURIComponent(JSON.stringify({ since: since.toISOString().slice(0, 10), until: until.toISOString().slice(0, 10) }));
  const accounts = ((await g(c, '/me/adaccounts?fields=id,name,currency,account_status&limit=100')).data ?? []) as { id: string; currency: string }[];
  const out: { account: { id: string; currency: string }; insight: any }[] = [];
  for (const a of accounts) {
    let next: string | null = `/${a.id}/insights?level=campaign&time_increment=1&limit=500&fields=campaign_id,campaign_name,spend,impressions,clicks,date_start,date_stop&time_range=${range}`;
    let pages = 0;
    while (next && pages++ < 200) { const r = await g(c, next); for (const i of r.data ?? []) out.push({ account: a, insight: i }); next = r.paging?.next ?? null; }
  }
  return { batches: mapInsights(out), cursor: { lastDate: until.toISOString().slice(0, 10) } };
}

export const metaAds: ConnectorDef = {
  id: 'meta_ads', name: 'Meta Ads', category: 'social_ads', editions: '*', modules: ['data', 'finance', 'market'], authMethod: 'oauth2', scopes: ['ads_read'],
  dataTypes: ['expense'], capabilities: { read: true, write: false, webhooks: false }, rateLimit: 'Graph API business-use-case limits; throttling retried with backoff',
  syncStrategy: 'daily campaign spend for 12 months, then the last 3 days on each 6h sync (restated spend is updated)', mappingVersion: '1.0',
  configured: () => (config.meta.appId && config.meta.appSecret ? null : 'Meta app credentials are not configured (set META_APP_ID and META_APP_SECRET)'),
  connect({ state, redirectUri }) {
    const q = new URLSearchParams({ client_id: config.meta.appId!, redirect_uri: redirectUri, state, scope: 'ads_read', response_type: 'code' });
    return { authorizeUrl: `https://www.facebook.com/${config.meta.graphVersion}/dialog/oauth?${q}` };
  },
  async completeAuthorization({ query, redirectUri }) {
    if (query.error) throw new ConnectorAuthError(`Meta authorization was declined (${query.error_reason ?? query.error})`);
    const q = new URLSearchParams({ client_id: config.meta.appId!, client_secret: config.meta.appSecret!, redirect_uri: redirectUri, code: query.code });
    const r1 = await fetch(`${graph()}/oauth/access_token?${q}`, { signal: AbortSignal.timeout(20000) });
    if (!r1.ok) throw new ConnectorAuthError(`Meta token exchange failed (${r1.status})`);
    const short = (await r1.json()) as any;
    // Exchange for a long-lived token (~60 days); expiry is tracked and surfaced as "reconnect required".
    const q2 = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: config.meta.appId!, client_secret: config.meta.appSecret!, fb_exchange_token: short.access_token });
    const r2 = await fetch(`${graph()}/oauth/access_token?${q2}`, { signal: AbortSignal.timeout(20000) });
    const long = r2.ok ? ((await r2.json()) as any) : short;
    const me = await g({ accessToken: long.access_token, account: '', scopes: [] }, '/me?fields=id,name');
    return { accessToken: long.access_token, expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : undefined, account: `${me.name ?? 'Meta user'} (${me.id})`, scopes: ['ads_read'] };
  },
  async validateConnection(c) { try { await g(c, '/me/adaccounts?fields=id&limit=1'); return { ok: true }; } catch (e) { return { ok: false, error: (e as Error).message }; } },
  async getAvailableResources(c) { const a = (await g(c, '/me/adaccounts?fields=id&limit=100')).data ?? []; return [{ type: 'ad_accounts', count: a.length }]; },
  async getGrantedScopes(c) {
    const p = (await g(c, '/me/permissions')).data ?? [];
    return p.filter((x: any) => x.status === 'granted').map((x: any) => x.permission);
  },
  fetchInitialData: (c, cur) => pull(c, cur, false),
  fetchIncrementalData: (c, cur) => pull(c, cur, true),
  validatePayload: (_r, p) => (Array.isArray(p) ? [] : ['payload must be an array']),
  async disconnect(c) {
    const res = await fetch(`${graph()}/me/permissions?access_token=${encodeURIComponent(c.accessToken)}`, { method: 'DELETE', signal: AbortSignal.timeout(20000) }).catch((e) => e as Error);
    if (res instanceof Error) return { revoked: false, error: res.message };
    return res.ok ? { revoked: true } : { revoked: false, error: `Meta revoke returned ${res.status}` };
  },
};
