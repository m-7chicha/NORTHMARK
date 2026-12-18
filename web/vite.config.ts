import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * Dev-only AI proxy: the browser posts {system, prompt, schema?, search?} to /ai-proxy/gemini and this server adds the
 * key from web/.env.local (git-ignored). The key never reaches the browser bundle.
 * shortcut: dev server only; a production build needs a real backend endpoint doing the same.
 */
function geminiProxy(env: Record<string, string>): Plugin {
  return {
    name: 'gemini-proxy',
    configureServer(server) {
      server.middlewares.use('/ai-proxy/gemini', async (req, res) => {
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method !== 'POST') return send(405, { error: 'POST only' });
        if (!env.GEMINI_API_KEY) return send(503, { error: 'No GEMINI_API_KEY in web/.env.local' });
        let raw = ''; for await (const c of req) raw += c;
        let input: { system?: string; prompt?: string; schema?: unknown; search?: boolean };
        try { input = JSON.parse(raw); } catch { return send(400, { error: 'Bad JSON' }); }
        if (!input.prompt || raw.length > 200_000) return send(400, { error: 'Missing or oversized prompt' });
        // Busy or out-of-quota models fall back to the next one instead of failing the person's question.
        // Fast model first (answers in seconds); the configured model and a preview model are the fallbacks.
        const models = [...new Set(['gemini-flash-lite-latest', env.GEMINI_MODEL || 'gemini-flash-latest', 'gemini-3-flash-preview'])];
        let model = models[0];
        const call = async (search: boolean) => {
          const body: Record<string, unknown> = {
            contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
            ...(input.system ? { systemInstruction: { parts: [{ text: input.system }] } } : {}),
            generationConfig: { temperature: 0.3, ...(input.schema && !search ? { responseMimeType: 'application/json', responseSchema: input.schema } : {}) },
            ...(search ? { tools: [{ google_search: {} }] } : {}),
          };
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(50_000),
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
          if (r.status === 503 || r.status === 429) return send(503, { error: 'The AI service is very busy right now. Nothing was lost — please try again in a few minutes.' });
          if (r.status !== 200) return send(502, { error: r.data?.error?.message ?? `Gemini error ${r.status}` });
          const cand = r.data.candidates?.[0];
          const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
          const sources = (cand?.groundingMetadata?.groundingChunks ?? []).map((g: any) => ({ title: g.web?.title, url: g.web?.uri })).filter((s: any) => s.url);
          send(200, { text, sources, searched, model });
        } catch (e) { send(502, { error: (e as Error).message }); }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), ''); // web/.env.local, wherever the server is started from
  return {
    plugins: [react(), tailwindcss(), geminiProxy(env)],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    // Astryx ships one entry per component; pre-bundle them together so the dev server does not re-optimize on every new page.
    optimizeDeps: {
      include: ['@astryxdesign/core/theme', '@astryxdesign/theme-neutral/built', ...['Button', 'Badge', 'Dialog', 'Drawer', 'DropdownMenu', 'Tooltip', 'TabList', 'Switch', 'Spinner', 'ProgressBar'].map((c) => `@astryxdesign/core/${c}`)],
    },
    server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
    build: {
      rollupOptions: { output: { manualChunks: { charts: ['recharts'], table: ['@tanstack/react-table'] } } },
    },
  };
});
