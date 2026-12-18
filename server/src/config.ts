import { resolve } from 'node:path';

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required configuration: ${name}`);
  return v;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  appOrigin: process.env.APP_ORIGIN ?? 'http://localhost:5173',
  publicApiUrl: process.env.PUBLIC_API_URL ?? 'http://localhost:4000',
  databaseUrl: req('DATABASE_URL'),
  encryptionKey: req('ENCRYPTION_KEY'),
  storageDir: resolve(process.env.STORAGE_DIR ?? '../var/storage'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB ?? 50) * 1024 * 1024,
  clamav: process.env.CLAMAV_HOST ? { host: process.env.CLAMAV_HOST, port: Number(process.env.CLAMAV_PORT ?? 3310) } : null,
  tesseractBin: process.env.TESSERACT_BIN || null,
  ai: {
    provider: (process.env.AI_PROVIDER ?? 'none') as 'anthropic' | 'none',
    model: process.env.AI_MODEL ?? 'claude-opus-5-5',
    anthropicKey: process.env.ANTHROPIC_API_KEY || null,
  },
  braveKey: process.env.BRAVE_SEARCH_API_KEY || null,
  square: {
    clientId: process.env.SQUARE_CLIENT_ID || null,
    clientSecret: process.env.SQUARE_CLIENT_SECRET || null,
    webhookKey: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY || null,
    env: (process.env.SQUARE_ENV ?? 'sandbox') as 'sandbox' | 'production',
  },
  meta: {
    appId: process.env.META_APP_ID || null,
    appSecret: process.env.META_APP_SECRET || null,
    graphVersion: process.env.META_GRAPH_VERSION || 'v23.0',
  },
  shopify: {
    clientId: process.env.SHOPIFY_CLIENT_ID || null,
    clientSecret: process.env.SHOPIFY_CLIENT_SECRET || null,
    scopes: (process.env.SHOPIFY_SCOPES ?? 'read_orders,read_products,read_customers').split(','),
  },
};
