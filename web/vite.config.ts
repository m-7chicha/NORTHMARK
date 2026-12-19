import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { handleGemini } from './gemini-proxy';

/** Dev server route for the AI proxy; on Vercel the same handler runs as api/gemini.ts. */
function geminiProxy(env: Record<string, string>): Plugin {
  return {
    name: 'gemini-proxy',
    configureServer(server) {
      server.middlewares.use('/ai-proxy/gemini', async (req, res) => {
        res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(JSON.stringify({ error: 'POST only' })); }
        let raw = ''; for await (const c of req) raw += c;
        const r = await handleGemini(raw, env.GEMINI_API_KEY, env.GEMINI_MODEL);
        res.statusCode = r.status; res.end(JSON.stringify(r.body));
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
