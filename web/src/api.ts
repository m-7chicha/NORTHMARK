import { useCallback, useEffect, useState } from 'react';
import { mockApi, mockOn } from './mock';

let csrf = '';
export const setCsrf = (t: string) => { csrf = t; };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET');
  if (mockOn()) { try { return await mockApi(method, path, opts.form ? { names: opts.form.getAll('file').map((f) => (f as File).name) } : opts.body); } catch (e: any) { throw new ApiError(e.status ?? 500, e.code ?? 'error', e.message); } }
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['x-csrf-token'] = csrf;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, credentials: 'same-origin', body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? res.statusText, data?.error?.details);
  return data as T;
}

/** Fetch-on-mount hook with explicit reload; errors are surfaced, never swallowed. */
export function useApi<T = any>(path: string | null, deps: unknown[] = []) {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: ApiError | null }>({ key: null, data: null, error: null });
  const [loading, setLoading] = useState(!!path);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try { const data = await api<T>(path); setState({ key: path, data, error: null }); } catch (e) { setState((s) => ({ ...s, key: path, error: e as ApiError })); } finally { setLoading(false); }
  }, [path, ...deps]);
  useEffect(() => { load(); }, [load]);
  // Data fetched for another path is never shown: avoids rendering one page's response with another's component.
  const fresh = state.key === path;
  const setData = useCallback((d: T | null | ((p: T | null) => T | null)) => setState((s) => ({ ...s, data: typeof d === 'function' ? (d as (p: T | null) => T | null)(s.data) : d })), []);
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: loading || (!!path && !fresh), reload: load, setData };
}

export const fmtNum = (v: unknown, d = 0) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: d }));
export const fmtMoney = (v: unknown, cur?: string | null) => (v === null || v === undefined ? '—' : `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}${cur ? ' ' + cur : ''}`);
export const fmtDate = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString() : '—');
export const fmtDateTime = (v: unknown) => (v ? new Date(String(v)).toLocaleString() : '—');
