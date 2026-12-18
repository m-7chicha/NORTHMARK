import { config } from '../config.js';
import { AiUnavailableError } from './provider.js';

export interface SearchResult { title: string; url: string; snippet: string }

/** External research tool (Brave Search API). Results are untrusted: stored as quoted evidence only. */
export async function webSearch(query: string): Promise<SearchResult[]> {
  if (!config.braveKey) throw new AiUnavailableError('External research is not configured (set BRAVE_SEARCH_API_KEY)');
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=10&safesearch=strict`;
  const res = await fetch(url, { headers: { accept: 'application/json', 'x-subscription-token': config.braveKey }, signal: AbortSignal.timeout(15000) });
  if (res.status === 401 || res.status === 403) throw new AiUnavailableError('Research provider rejected the API key');
  if (!res.ok) throw new Error(`Research provider error ${res.status}`);
  const body = (await res.json()) as any;
  const strip = (s: string) => String(s ?? '').replace(/<[^>]+>/g, '').slice(0, 600);
  return (body?.web?.results ?? []).slice(0, 10).map((r: any) => ({ title: strip(r.title).slice(0, 200), url: String(r.url).slice(0, 1000), snippet: strip(r.description) }));
}
