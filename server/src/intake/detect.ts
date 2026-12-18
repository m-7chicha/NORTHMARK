import { fileTypeFromBuffer } from 'file-type';

export type Format =
  | 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'doc' | 'xls' | 'ppt' | 'csv' | 'tsv' | 'txt' | 'markdown' | 'json' | 'xml'
  | 'image' | 'zip' | 'executable' | 'unknown';

export interface Detected { format: Format; mime: string; reason: string }

const EXECUTABLE_EXT = new Set(['exe', 'elf', 'macho', 'dll', 'msi', 'class', 'dex', 'apk', 'deb', 'rpm', 'wasm']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'tif', 'tiff', 'bmp', 'heic', 'avif']);

/** Detect the real format from content (magic bytes, then text sniffing). The extension is only a tiebreaker. */
export async function detectFormat(buf: Buffer, originalName: string): Promise<Detected> {
  const ext = originalName.toLowerCase().split('.').pop() ?? '';
  const ft = await fileTypeFromBuffer(buf);
  if (ft) {
    if (ft.ext === 'pdf') return { format: 'pdf', mime: ft.mime, reason: 'PDF signature' };
    if (ft.ext === 'docx') return { format: 'docx', mime: ft.mime, reason: 'OOXML word document' };
    if (ft.ext === 'xlsx') return { format: 'xlsx', mime: ft.mime, reason: 'OOXML spreadsheet' };
    if (ft.ext === 'pptx') return { format: 'pptx', mime: ft.mime, reason: 'OOXML presentation' };
    if (ft.ext === 'cfb') {
      const legacy = ({ doc: 'doc', xls: 'xls', ppt: 'ppt' } as const)[ext as 'doc'] ?? 'doc';
      return { format: legacy, mime: 'application/x-cfb', reason: 'Legacy OLE compound document' };
    }
    if (ft.ext === 'zip') return { format: 'zip', mime: ft.mime, reason: 'ZIP signature' };
    if (IMAGE_EXT.has(ft.ext)) return { format: 'image', mime: ft.mime, reason: `${ft.ext.toUpperCase()} image signature` };
    if (EXECUTABLE_EXT.has(ft.ext)) return { format: 'executable', mime: ft.mime, reason: `Executable content (${ft.ext})` };
    if (ft.ext === 'xml') return { format: 'xml', mime: 'application/xml', reason: 'XML declaration' };
    return { format: 'unknown', mime: ft.mime, reason: `Unsupported binary format (${ft.ext})` };
  }
  // No magic bytes: must be text to be supported.
  const sample = buf.subarray(0, 64 * 1024);
  if (sample.includes(0)) return { format: 'unknown', mime: 'application/octet-stream', reason: 'Binary content of unknown type' };
  const text = sample.toString('utf8').replace(/^﻿/, '');
  const t = text.trimStart();
  if (/^#!/.test(t)) return { format: 'executable', mime: 'text/x-script', reason: 'Script with interpreter directive' };
  if ((t.startsWith('{') || t.startsWith('[')) && looksJson(buf)) return { format: 'json', mime: 'application/json', reason: 'Valid JSON' };
  if (t.startsWith('<?xml') || (/^<[a-zA-Z]/.test(t) && !/^<(!doctype\s+)?html/i.test(t))) return { format: 'xml', mime: 'application/xml', reason: 'XML markup' };
  const delim = sniffDelimiter(text);
  if (delim === '\t') return { format: 'tsv', mime: 'text/tab-separated-values', reason: 'Consistent tab-delimited columns' };
  if (delim) return { format: 'csv', mime: 'text/csv', reason: `Consistent "${delim}"-delimited columns` };
  if (ext === 'md' || ext === 'markdown' || /^#{1,6}\s/m.test(text)) return { format: 'markdown', mime: 'text/markdown', reason: 'Markdown text' };
  return { format: 'txt', mime: 'text/plain', reason: 'Plain text' };
}

function looksJson(buf: Buffer) {
  try { JSON.parse(buf.toString('utf8').replace(/^﻿/, '')); return true; } catch { return false; }
}

/** A delimiter is accepted when ≥2 lines share the same column count (≥2 columns). */
export function sniffDelimiter(text: string): string | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  if (lines.length < 2) return null;
  let best: { d: string; score: number } | null = null;
  for (const d of [',', ';', '\t', '|']) {
    const counts = lines.map((l) => splitQuoted(l, d).length);
    const first = counts[0];
    if (first < 2) continue;
    const consistent = counts.filter((c) => c === first).length / counts.length;
    if (consistent >= 0.8 && (!best || first * consistent > best.score)) best = { d, score: first * consistent };
  }
  return best?.d ?? null;
}

function splitQuoted(line: string, d: string) {
  const out: string[] = []; let cur = ''; let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === d && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
