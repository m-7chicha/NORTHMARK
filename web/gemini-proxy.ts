/**
 * Gemini proxy shared by the Vite dev server (vite.config.ts) and the Vercel function (api/gemini.ts).
 * The browser posts {system, prompt, schema?, search?}; the key is added here and never reaches the browser bundle.
 */
export async function handleGemini(raw: string, key: string | undefined, configuredModel?: string): Promise<{ status: number; body: unknown }> {
  if (!key) return { status: 503, body: { error: 'No GEMINI_API_KEY configured' } };
  let input: { system?: string; prompt?: string; schema?: unknown; search?: boolean };
  try { input = JSON.parse(raw); } catch { return { status: 400, body: { error: 'Bad JSON' } }; }
  if (!input.prompt || raw.length > 200_000) return { status: 400, body: { error: 'Missing or oversized prompt' } };
  // Busy or out-of-quota models fall back to the next one instead of failing the person's question.
  // Fast model first (answers in seconds); the configured model and a preview model are the fallbacks.
  const models = [...new Set(['gemini-flash-lite-latest', configuredModel || 'gemini-flash-latest', 'gemini-3-flash-preview'])];
  let model = models[0];
  const call = async (search: boolean) => {
    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
      ...(input.system ? { systemInstruction: { parts: [{ text: input.system }] } } : {}),
      generationConfig: { temperature: 0.3, ...(input.schema && !search ? { responseMimeType: 'application/json', responseSchema: input.schema } : {}) },
      ...(search ? { tools: [{ google_search: {} }] } : {}),
    };
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(50_000),
    }).catch(() => null); // a stuck model counts as busy, so the next one is tried
    if (!r) return { status: 503, data: { error: { message: `${model} did not answer in time` } } };
    return { status: r.status, data: await r.json() as any };
  };
  try {
    let searched = !!input.search;
    const busy = (x: { status: number }) => x.status === 429 || x.status === 503;
    const pause = () => new Promise((ok) => setTimeout(ok, 2500));
    let r = await call(searched);
    if (busy(r) && !searched) { await pause(); r = await call(false); } // demand spikes usually pass within seconds
    if (searched && r.status === 429) { searched = false; r = await call(false); } // web search not in this key's quota
    for (const next of models.slice(1)) { if (!busy(r)) break; model = next; r = await call(false); if (busy(r)) { await pause(); r = await call(false); } }
    if (r.status === 503 || r.status === 429) return { status: 503, body: { error: 'The AI service is very busy right now. Nothing was lost — please try again in a few minutes.' } };
    if (r.status !== 200) return { status: 502, body: { error: r.data?.error?.message ?? `Gemini error ${r.status}` } };
    const cand = r.data.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
    const sources = (cand?.groundingMetadata?.groundingChunks ?? []).map((g: any) => ({ title: g.web?.title, url: g.web?.uri })).filter((s: any) => s.url);
    return { status: 200, body: { text, sources, searched, model } };
  } catch (e) { return { status: 502, body: { error: (e as Error).message } }; }
}
