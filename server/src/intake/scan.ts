import net from 'node:net';
import JSZip from 'jszip';
import { config } from '../config.js';
import type { Format } from './detect.js';

export interface ScanResult {
  verdict: 'clean' | 'suspicious' | 'malicious';
  engines: string[];
  findings: string[];
  reviewReasons: string[];
}

const ARCHIVE_LIMITS = { maxEntries: 200, maxTotalBytes: 200 * 1024 * 1024, maxRatio: 100 };
export { ARCHIVE_LIMITS };

/**
 * Security scan: built-in structural heuristics always run; ClamAV (clamd INSTREAM) runs when configured.
 * Files are never executed. Macros and embedded scripts are reported, not run.
 */
export async function securityScan(buf: Buffer, format: Format): Promise<ScanResult> {
  const r: ScanResult = { verdict: 'clean', engines: ['builtin-heuristics'], findings: [], reviewReasons: [] };
  if (format === 'executable') { r.verdict = 'malicious'; r.findings.push('Executable or script content is not accepted'); }

  if (format === 'pdf') {
    const head = buf.toString('latin1');
    if (/\/JavaScript|\/JS\s*[(<]/.test(head)) { r.verdict = 'suspicious'; r.findings.push('PDF contains embedded JavaScript (ignored)'); r.reviewReasons.push('PDF contains embedded scripts'); }
    if (/\/Launch|\/EmbeddedFile/.test(head)) { r.verdict = 'suspicious'; r.findings.push('PDF contains launch actions or embedded files (ignored)'); r.reviewReasons.push('PDF contains embedded files or launch actions'); }
  }

  if (format === 'docx' || format === 'xlsx' || format === 'pptx' || format === 'zip') {
    try {
      const zip = await JSZip.loadAsync(buf);
      const entries = Object.values(zip.files);
      let total = 0;
      for (const e of entries) total += (e as any)._data?.uncompressedSize ?? 0;
      if (entries.length > ARCHIVE_LIMITS.maxEntries * (format === 'zip' ? 1 : 25)) { r.verdict = 'malicious'; r.findings.push(`Too many archive entries (${entries.length})`); }
      if (total > ARCHIVE_LIMITS.maxTotalBytes || (buf.length > 0 && total / buf.length > ARCHIVE_LIMITS.maxRatio)) {
        r.verdict = 'malicious'; r.findings.push('Decompression bomb characteristics (size/ratio limit exceeded)');
      }
      if (entries.some((e) => /vbaProject\.bin$|\.bin$/i.test(e.name) && /vba/i.test(e.name))) {
        if (r.verdict === 'clean') r.verdict = 'suspicious';
        r.findings.push('Document contains VBA macros (never executed)');
        r.reviewReasons.push('Contains macros — content extracted as data only');
      }
      if (entries.some((e) => e.name.includes('..') || e.name.startsWith('/'))) { r.verdict = 'malicious'; r.findings.push('Archive contains path traversal entries'); }
    } catch (e) {
      r.verdict = 'malicious';
      r.findings.push(/encrypt/i.test((e as Error).message) ? 'Encrypted archive cannot be inspected' : 'Corrupt or unreadable container');
    }
  }

  if (config.clamav) {
    r.engines.push('clamav');
    const res = await clamScan(buf).catch((e) => `ERROR ${(e as Error).message}`);
    if (/FOUND/.test(res)) { r.verdict = 'malicious'; r.findings.push(`ClamAV: ${res.replace(/^stream:\s*/, '')}`); }
    else if (/ERROR/.test(res)) throw new Error(`Malware scanner unavailable: ${res}`); // transient → job retry
  } else {
    r.findings.push('ClamAV not configured: heuristic scan only (set CLAMAV_HOST)');
  }
  return r;
}

function clamScan(buf: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection(config.clamav!.port, config.clamav!.host);
    let out = '';
    sock.setTimeout(30000, () => { sock.destroy(); reject(new Error('timeout')); });
    sock.on('error', reject);
    sock.on('data', (d) => { out += d.toString(); });
    sock.on('end', () => resolve(out.trim()));
    sock.on('connect', () => {
      sock.write('zINSTREAM\0');
      for (let i = 0; i < buf.length; i += 64 * 1024) {
        const chunk = buf.subarray(i, i + 64 * 1024);
        const len = Buffer.alloc(4); len.writeUInt32BE(chunk.length);
        sock.write(len); sock.write(chunk);
      }
      sock.end(Buffer.alloc(4));
    });
  });
}
