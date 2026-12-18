import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { XMLParser } from 'fast-xml-parser';
import { extractText, getDocumentProxy } from 'unpdf';
import { config } from '../config.js';
import type { Format } from './detect.js';

const run = promisify(execFile);

export interface Table { name: string; headers: string[]; rows: Record<string, unknown>[] }
export interface Extraction { text: string; tables: Table[]; metadata: Record<string, unknown>; warnings: string[] }
export interface Parser { id: string; version: string; formats: Format[]; parse(buf: Buffer, name: string): Promise<Extraction> }

export class UnsupportedFormat extends Error {}

const MAX_TEXT = 2_000_000;
const MAX_ROWS = 100_000;
const clip = (s: string) => (s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) : s);

/** Turn a 2D grid into a table: first row with ≥2 non-empty cells is the header. */
export function gridToTable(name: string, grid: unknown[][]): Table | null {
  const hi = grid.findIndex((r) => r.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length >= 2);
  if (hi < 0) return null;
  const seen = new Map<string, number>();
  const headers = grid[hi].map((h, i) => {
    let k = String(h ?? '').trim() || `column_${i + 1}`;
    const n = seen.get(k) ?? 0; seen.set(k, n + 1);
    if (n) k = `${k}_${n + 1}`;
    return k;
  });
  const rows = grid.slice(hi + 1, hi + 1 + MAX_ROWS)
    .filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? null])));
  return rows.length ? { name, headers, rows } : null;
}

const delimited = (delimiter: string): Parser['parse'] => async (buf) => {
  const records: string[][] = parseCsv(buf.toString('utf8').replace(/^﻿/, ''), { delimiter, relax_column_count: true, skip_empty_lines: true, relax_quotes: true });
  const t = gridToTable('data', records);
  const warnings = records.length - 1 > MAX_ROWS ? [`Only the first ${MAX_ROWS} rows were extracted`] : [];
  return { text: '', tables: t ? [t] : [], metadata: { rows: records.length }, warnings };
};

// Bundled OCR (tesseract.js + language data from npm, no network). TESSERACT_BIN uses the system binary instead.
let ocrWorker: Promise<any> | null = null;
async function bundledWorker() {
  if (!ocrWorker) ocrWorker = (async () => {
    const { createWorker } = await import('tesseract.js');
    const dir = join(config.storageDir, '..', 'ocr-lang');
    await mkdir(dir, { recursive: true });
    const req = createRequire(import.meta.url);
    for (const l of OCR_LANGS) {
      const target = join(dir, `${l}.traineddata.gz`);
      try { await stat(target); } catch { await copyFile(join(dirname(req.resolve(`@tesseract.js-data/${l}/package.json`)), '4.0.0_best_int', `${l}.traineddata.gz`), target); }
    }
    return createWorker(OCR_LANGS, 1, { langPath: dir, cachePath: dir, gzip: true, cacheMethod: 'none' });
  })().catch((e) => { ocrWorker = null; throw e; });
  return ocrWorker;
}
const OCR_LANGS = ['eng', 'fra', 'ara'];

async function ocrImage(path: string): Promise<string> {
  if (config.tesseractBin) {
    const { stdout } = await run(config.tesseractBin, [path, 'stdout', '-l', 'eng+fra+ara'], { timeout: 120000, maxBuffer: 32 * 1024 * 1024 })
      .catch(() => run(config.tesseractBin!, [path, 'stdout'], { timeout: 120000, maxBuffer: 32 * 1024 * 1024 }));
    return stdout;
  }
  const w = await bundledWorker();
  const { data } = await w.recognize(await readFile(path));
  return data.text as string;
}

/** Legacy binary Office files (.doc/.xls/.ppt) are converted to OOXML by LibreOffice when LIBREOFFICE_BIN is set. */
async function convertLegacy(buf: Buffer, from: 'doc' | 'xls' | 'ppt'): Promise<Buffer> {
  const bin = process.env.LIBREOFFICE_BIN;
  if (!bin) throw new UnsupportedFormat(`Legacy .${from} files need LibreOffice for conversion (set LIBREOFFICE_BIN), or save the file as .${from}x and upload again.`);
  return withTemp(async (dir) => {
    await writeFile(join(dir, `in.${from}`), buf);
    // Macros are never run: conversion is headless with no macro execution.
    await run(bin, ['--headless', '--norestore', '--convert-to', `${from}x`, '--outdir', dir, join(dir, `in.${from}`)], { timeout: 180000 });
    return readFile(join(dir, `in.${from}x`));
  });
}

async function withTemp<T>(fn: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(tmpdir(), 'sgi-ocr-'));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

export const PARSERS: Parser[] = [
  { id: 'csv', version: '1', formats: ['csv'], parse: async (b, n) => delimited(sniffForCsv(b))(b, n) },
  { id: 'tsv', version: '1', formats: ['tsv'], parse: delimited('\t') },
  {
    id: 'xlsx', version: '1', formats: ['xlsx'],
    async parse(buf) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as any);
      const tables: Table[] = []; const warnings: string[] = [];
      wb.eachSheet((ws) => {
        const grid: unknown[][] = [];
        ws.eachRow({ includeEmpty: false }, (row) => {
          const vals = (row.values as unknown[]).slice(1).map((v: any) =>
            v && typeof v === 'object' && !(v instanceof Date) ? (v.result ?? v.text ?? v.richText?.map((r: any) => r.text).join('') ?? null) : v);
          grid.push(vals);
        });
        const t = gridToTable(ws.name, grid);
        if (t) tables.push(t); else warnings.push(`Sheet "${ws.name}" has no tabular data`);
      });
      return { text: '', tables, metadata: { sheets: wb.worksheets.map((w) => w.name), creator: wb.creator }, warnings };
    },
  },
  {
    id: 'pdf', version: '1', formats: ['pdf'],
    async parse(buf) {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const { totalPages, text } = await extractText(pdf, { mergePages: true });
      const t = String(text ?? '');
      if (t.replace(/\s/g, '').length >= 20) return { text: clip(t), tables: [], metadata: { pages: totalPages }, warnings: [] };
      // Scanned PDF: rasterise (poppler pdftoppm) then OCR.
      const ocr = await withTemp(async (dir) => {
        await writeFile(join(dir, 'in.pdf'), buf);
        await run(process.env.PDFTOPPM_BIN || 'pdftoppm', ['-r', '200', '-png', '-l', '30', join(dir, 'in.pdf'), join(dir, 'p')], { timeout: 180000 })
          .catch((e) => { throw e.code === 'ENOENT' ? new UnsupportedFormat('Scanned PDF needs poppler-utils (pdftoppm) to be installed for OCR') : e; });
        const pages = (await readdir(dir)).filter((f) => f.endsWith('.png')).sort();
        const out: string[] = [];
        for (const p of pages) out.push(await ocrImage(join(dir, p)));
        return out.join('\n\f\n');
      });
      return { text: clip(ocr), tables: [], metadata: { pages: totalPages, ocr: true }, warnings: ['Text obtained by OCR; verify values'] };
    },
  },
  {
    id: 'docx', version: '1', formats: ['docx'],
    async parse(buf) {
      const { value, messages } = await mammoth.extractRawText({ buffer: buf });
      const zip = await JSZip.loadAsync(buf);
      const xml = await zip.file('word/document.xml')?.async('string');
      const tables: Table[] = [];
      if (xml) {
        const tblRe = /<w:tbl>([\s\S]*?)<\/w:tbl>/g; let m; let i = 0;
        while ((m = tblRe.exec(xml))) {
          const grid = [...m[1].matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)].map((tr) =>
            [...tr[0].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((tc) => [...tc[1].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('')));
          const t = gridToTable(`table_${++i}`, grid); if (t) tables.push(t);
        }
      }
      return { text: clip(value), tables, metadata: {}, warnings: messages.map((m) => m.message).slice(0, 10) };
    },
  },
  {
    id: 'pptx', version: '1', formats: ['pptx'],
    async parse(buf) {
      const zip = await JSZip.loadAsync(buf);
      const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/g)!.pop()) - Number(b.match(/\d+/g)!.pop()));
      const parts: string[] = [];
      for (const s of slides) {
        const xml = await zip.file(s)!.async('string');
        parts.push([...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '));
      }
      return { text: clip(parts.map((p, i) => `[Slide ${i + 1}] ${p}`).join('\n')), tables: [], metadata: { slides: slides.length }, warnings: [] };
    },
  },
  { id: 'text', version: '1', formats: ['txt', 'markdown'], async parse(buf) { return { text: clip(buf.toString('utf8')), tables: [], metadata: {}, warnings: [] }; } },
  {
    id: 'json', version: '1', formats: ['json'],
    async parse(buf) {
      const data = JSON.parse(buf.toString('utf8').replace(/^﻿/, ''));
      const arr = Array.isArray(data) ? data : Object.values(data).find((v) => Array.isArray(v) && v.length && typeof v[0] === 'object');
      const tables: Table[] = [];
      if (Array.isArray(arr) && arr.length && typeof arr[0] === 'object') {
        const rows = arr.slice(0, MAX_ROWS).map((o: any) => flatten(o));
        const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        tables.push({ name: 'data', headers, rows });
      }
      return { text: tables.length ? '' : clip(JSON.stringify(data, null, 1)), tables, metadata: {}, warnings: [] };
    },
  },
  {
    id: 'xml', version: '1', formats: ['xml'],
    async parse(buf) {
      // No entity expansion / DTD processing (XXE-safe).
      const doc = new XMLParser({ ignoreAttributes: false, processEntities: false, ignoreDeclaration: true }).parse(buf.toString('utf8'));
      const arr = findArray(doc);
      const tables: Table[] = [];
      if (arr) {
        const rows = arr.slice(0, MAX_ROWS).map((o: any) => flatten(typeof o === 'object' ? o : { value: o }));
        tables.push({ name: 'data', headers: [...new Set(rows.flatMap((r) => Object.keys(r)))], rows });
      }
      return { text: tables.length ? '' : clip(JSON.stringify(doc)), tables, metadata: {}, warnings: [] };
    },
  },
  {
    id: 'ocr-image', version: '1', formats: ['image'],
    async parse(buf) {
      const text = await withTemp(async (dir) => { const p = join(dir, 'img'); await writeFile(p, buf); return ocrImage(p); });
      return { text: clip(text), tables: [], metadata: { ocr: true }, warnings: ['Text obtained by OCR; verify values'] };
    },
  },
];

for (const [legacy, modern] of [['doc', 'docx'], ['xls', 'xlsx'], ['ppt', 'pptx']] as const) {
  PARSERS.push({ id: `${legacy}-libreoffice`, version: '1', formats: [legacy], async parse(buf, name) {
    const out = await PARSERS.find((p) => p.formats.includes(modern))!.parse(await convertLegacy(buf, legacy), name);
    return { ...out, warnings: [...out.warnings, `Converted from legacy .${legacy} with LibreOffice`] };
  } });
}

/** Extensible: additional parsers register here (e.g. legacy .doc via a converter service). */
export function registerParser(p: Parser) { PARSERS.unshift(p); }
export const parserFor = (f: Format) => PARSERS.find((p) => p.formats.includes(f));

function sniffForCsv(buf: Buffer) {
  const first = buf.toString('utf8', 0, 4096).split(/\r?\n/)[0] ?? '';
  const counts = [',', ';', '|'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

function flatten(o: Record<string, unknown>, prefix = '', out: Record<string, unknown> = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(out).length < 200) flatten(v as Record<string, unknown>, key, out);
    else out[key] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return out;
}

function findArray(node: unknown, depth = 0): any[] | null {
  if (depth > 6 || !node || typeof node !== 'object') return null;
  for (const v of Object.values(node as object)) {
    if (Array.isArray(v) && v.length > 1) return v;
    const f = findArray(v, depth + 1);
    if (f) return f;
  }
  return null;
}

