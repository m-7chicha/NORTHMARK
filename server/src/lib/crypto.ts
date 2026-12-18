import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from '../config.js';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

/** Stable JSON (sorted keys) so payload hashes are reproducible. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
export const payloadHash = (v: unknown) => sha256(canonicalJson(v));

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, s, k] = stored.split('$');
  if (alg !== 'scrypt' || !s || !k) return false;
  const expected = Buffer.from(k, 'base64');
  const key = await scryptAsync(pw, Buffer.from(s, 'base64'), expected.length);
  return timingSafeEqual(key, expected);
}

const encKey = () => {
  const k = Buffer.from(config.encryptionKey, 'hex');
  if (k.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes hex');
  return k;
};
export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', encKey(), iv);
  const ciphertext = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return { ciphertext, iv, tag: c.getAuthTag() };
}
export function decrypt(e: { ciphertext: Buffer; iv: Buffer; tag: Buffer }) {
  const d = createDecipheriv('aes-256-gcm', encKey(), e.iv);
  d.setAuthTag(e.tag);
  return Buffer.concat([d.update(e.ciphertext), d.final()]).toString('utf8');
}
