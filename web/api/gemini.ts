import { handleGemini } from '../gemini-proxy.js';

/** Vercel function behind /ai-proxy/gemini (see vercel.json). Set GEMINI_API_KEY (and optionally GEMINI_MODEL) in the Vercel project. */
export async function POST(request: Request) {
  const r = await handleGemini(await request.text(), process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL);
  return Response.json(r.body, { status: r.status });
}
