import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '../src/config.js';
import { mapSquare } from '../src/integrations/square.js';
import { mapInsights } from '../src/integrations/meta-ads.js';
import { call, getApp, register } from './helpers.js';
import { work } from './fixtures.js';

const realFetch = globalThis.fetch;
afterEach(() => { vi.unstubAllGlobals(); });

/** Route provider HTTP calls to canned responses; everything else is a test failure. */
function mockProvider(routes: [RegExp, (url: string, init?: RequestInit) => unknown][]) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const r = routes.find(([re]) => re.test(String(url)));
    if (!r) throw new Error(`Unexpected outbound call ${url}`);
    return new Response(JSON.stringify(r[1](String(url), init)), { status: 200, headers: { 'content-type': 'application/json' } });
  });
}

async function connect(s: any, provider: string, account = 'acct') {
  const start = await call(s, 'POST', '/api/integrations/connections', { providerId: provider, account });
  expect(start.status).toBe(201);
  const state = new URL(start.body.authorizeUrl).searchParams.get('state')!;
  const app = await getApp();
  const cb = await app.inject({ method: 'GET', url: `/api/integrations/oauth/${provider}/callback?state=${encodeURIComponent(state)}&code=abc` });
  expect(cb.headers.location).toMatch(/result=connected/);
  await work();
  return (await call(s, 'GET', '/api/integrations/connections')).body.find((c: any) => c.provider_id === provider);
}

describe('Square POS connector', () => {
  it('maps orders with catalog SKUs, customers and locations to canonical rows', () => {
    const b = mapSquare({
      locations: [{ id: 'L1', name: 'Downtown' }], customers: [{ id: 'C1', given_name: 'Ana', email_address: 'ANA@x.test' }],
      items: [{ item_data: { name: 'Latte', variations: [{ id: 'V1', item_variation_data: { name: 'Regular', sku: 'LAT', price_money: { amount: 450, currency: 'USD' } } }] } }],
      orders: [{ id: 'O1', state: 'COMPLETED', location_id: 'L1', customer_id: 'C1', created_at: '2026-05-01T10:00:00Z', line_items: [{ name: 'Latte', variation_name: 'Regular', quantity: '2', catalog_object_id: 'V1', base_price_money: { amount: 450, currency: 'USD' }, total_money: { amount: 900, currency: 'USD' } }] }, { id: 'O2', state: 'OPEN', line_items: [] }],
    });
    expect(b.find((x) => x.entity === 'transaction')!.rows).toEqual([expect.objectContaining({ external_ref: 'square:O1', sku: 'LAT', amount: 9, quantity: 2, branch: 'Downtown', customer_email: 'ana@x.test' })]);
  });

  it('authorizes, syncs into canonical records, verifies webhooks and triggers a sync', async () => {
    Object.assign(config.square, { clientId: 'sq-id', clientSecret: 'sq-secret', webhookKey: 'sq-hook' });
    mockProvider([
      [/oauth2\/token/, () => ({ access_token: 'sq-token', refresh_token: 'r', expires_at: new Date(Date.now() + 30 * 86400000).toISOString(), merchant_id: 'M1' })],
      [/v2\/locations/, () => ({ locations: [{ id: 'L1', name: 'Downtown' }] })],
      [/v2\/customers/, () => ({ customers: [{ id: 'C1', given_name: 'Ana', email_address: 'ana@x.test' }] })],
      [/v2\/catalog\/list/, () => ({ objects: [{ item_data: { name: 'Latte', variations: [{ id: 'V1', item_variation_data: { name: 'Regular', sku: 'LAT', price_money: { amount: 450, currency: 'USD' } } }] } }] })],
      [/v2\/orders\/search/, () => ({ orders: [{ id: 'O1', state: 'COMPLETED', location_id: 'L1', customer_id: 'C1', created_at: '2026-05-01T10:00:00Z', line_items: [{ name: 'Latte', quantity: '2', catalog_object_id: 'V1', base_price_money: { amount: 450, currency: 'USD' }, total_money: { amount: 900, currency: 'USD' } }] }] })],
    ]);
    const s = await register();
    const conn = await connect(s, 'square');
    expect(conn.status).toBe('connected');
    const tx = (await call(s, 'GET', '/api/data/transactions')).body.items;
    expect(tx[0]).toMatchObject({ external_ref: 'square:O1', customer: 'Ana', source_connection_id: conn.id });
    // Webhook: signed over notification URL + body; duplicate deliveries are ignored.
    const body = JSON.stringify({ event_id: 'E1', type: 'order.updated', data: {} });
    const url = `${config.publicApiUrl}/api/webhooks/square/${conn.id}`;
    const sig = createHmac('sha256', 'sq-hook').update(url + body).digest('base64');
    const app = await getApp();
    const bad = await app.inject({ method: 'POST', url: `/api/webhooks/square/${conn.id}`, headers: { 'content-type': 'application/json', 'x-square-hmacsha256-signature': 'nope' }, payload: body });
    expect(bad.statusCode).toBe(401);
    for (let i = 0; i < 2; i++) expect((await app.inject({ method: 'POST', url: `/api/webhooks/square/${conn.id}`, headers: { 'content-type': 'application/json', 'x-square-hmacsha256-signature': sig }, payload: body })).statusCode).toBe(200);
    await work();
    const runs = (await call(s, 'GET', '/api/integrations/connections')).body[0].runs;
    expect(runs.map((r: any) => r.kind)).toEqual(expect.arrayContaining(['initial', 'incremental']));
    Object.assign(config.square, { clientId: null, clientSecret: null, webhookKey: null });
  });
});

describe('Meta Ads connector', () => {
  it('maps daily campaign spend to expenses with a stable key per campaign-day', () => {
    const b = mapInsights([{ account: { id: 'act_1', currency: 'EUR' }, insight: { campaign_id: '9', campaign_name: 'Spring', spend: '12.50', impressions: '1000', clicks: '20', date_start: '2026-05-01' } }, { account: { id: 'act_1', currency: 'EUR' }, insight: { campaign_id: '9', spend: '0', date_start: '2026-05-02' } }]);
    expect(b[0].rows).toEqual([expect.objectContaining({ amount: 12.5, category: 'Advertising', _dedupe: 'ex:meta:act_1:9:2026-05-01' })]);
  });

  it('syncs ad spend as expenses and updates restated spend instead of duplicating it', async () => {
    Object.assign(config.meta, { appId: 'm-id', appSecret: 'm-secret' });
    let spend = '10.00';
    mockProvider([
      [/oauth\/access_token/, () => ({ access_token: 'm-token', expires_in: 5184000 })],
      [/\/me\?fields/, () => ({ id: '1', name: 'Owner' })],
      [/\/me\/adaccounts/, () => ({ data: [{ id: 'act_1', name: 'Main', currency: 'EUR' }] })],
      [/\/me\/permissions/, () => ({ data: [{ permission: 'ads_read', status: 'granted' }] })],
      [/act_1\/insights/, () => ({ data: [{ campaign_id: '9', campaign_name: 'Spring', spend, impressions: '100', clicks: '3', date_start: '2026-05-01', date_stop: '2026-05-01' }] })],
    ]);
    const s = await register();
    const conn = await connect(s, 'meta_ads');
    let ex = (await call(s, 'GET', '/api/data/expenses')).body;
    expect(ex.total).toBe(1);
    expect(ex.items[0]).toMatchObject({ category: 'Advertising', amount: 10, supplier: 'Meta Platforms' });
    spend = '14.00';
    await call(s, 'POST', `/api/integrations/connections/${conn.id}/sync`, {});
    await work();
    ex = (await call(s, 'GET', '/api/data/expenses')).body;
    expect(ex.total).toBe(1);
    expect(ex.items[0].amount).toBe(14);
    Object.assign(config.meta, { appId: null, appSecret: null });
  });
});

export { realFetch };
