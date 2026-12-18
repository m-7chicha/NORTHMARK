import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { drain } from '../src/core/queue.js';
import { getApp, type Sess } from './helpers.js';

export async function upload(s: Sess, files: { name: string; data: Buffer | string; mime?: string }[], fields: Record<string, string> = {}) {
  const boundary = '----sgitest' + Math.random().toString(16).slice(2);
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  for (const f of files) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${f.name}"\r\nContent-Type: ${f.mime ?? 'application/octet-stream'}\r\n\r\n`));
    parts.push(Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data));
    parts.push(Buffer.from('\r\n'));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const app = await getApp();
  const res = await app.inject({ method: 'POST', url: '/api/intake/files', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload: Buffer.concat(parts) });
  return { status: res.statusCode, body: res.json() };
}

export const work = () => drain(1000);

/** Sales CSV with repeat customers, multi-line orders, costs and an inactive segment. */
export function salesCsv(opts: { months?: number; endDate?: Date } = {}) {
  const months = opts.months ?? 8;
  const end = opts.endDate ?? new Date(Date.UTC(2026, 10, 30));
  const lines = ['Order ID,Order Date,Customer,Customer Email,Product,SKU,Qty,Unit Price,Unit Cost,Total,Channel'];
  const products = [['Espresso Beans 1kg', 'ESP-1', 24, 12], ['Milk Frother', 'FRO-1', 40, 31], ['Ceramic Mug', 'MUG-1', 12, 4], ['Paper Filters', 'FIL-1', 6, 2]];
  let n = 1000;
  const days = months * 30;
  for (let d = days; d >= 0; d -= 2) {
    const date = new Date(end.getTime() - d * 86400000);
    const ds = `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
    // 30 customers: 0-9 lapsed early (only first half), 10-29 active throughout
    for (let k = 0; k < 2; k++) {
      const ci = d > days / 2 ? (n % 30) : 10 + (n % 20);
      const order = `SO-${n++}`;
      const p1 = products[n % 4]; const p2 = products[(n + 1) % 4];
      lines.push(`${order},${ds},Customer ${ci},customer${ci}@example.test,${p1[0]},${p1[1]},2,${p1[2]},${p1[3]},${2 * (p1[2] as number)},store`);
      if (n % 3 === 0) {
        lines.push(`${order},${ds},Customer ${ci},customer${ci}@example.test,${products[0][0]},${products[0][1]},1,${products[0][2]},${products[0][3]},${products[0][2]},store`);
        lines.push(`${order},${ds},Customer ${ci},customer${ci}@example.test,${products[3][0]},${products[3][1]},1,${products[3][2]},${products[3][3]},${products[3][2]},store`);
      } else if (p2[1] !== p1[1]) lines.push(`${order},${ds},Customer ${ci},customer${ci}@example.test,${p2[0]},${p2[1]},1,${p2[2]},${p2[3]},${p2[2]},online`);
    }
  }
  return lines.join('\n');
}

export async function expensesXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Expenses');
  ws.addRow(['Expense report Q3']);
  ws.addRow(['Date', 'Category', 'Description', 'Supplier', 'Amount']);
  const cats = ['Rent', 'Rent', 'Rent', 'Utilities', 'Marketing', 'Supplies'];
  for (let i = 0; i < 24; i++) ws.addRow([new Date(Date.UTC(2026, 6 + Math.floor(i / 8), 1 + (i % 8) * 3)), cats[i % cats.length], `Item ${i}`, `Vendor ${i % 3}`, 100 + i * 10]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function docx(text: string) {
  const z = new JSZip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${text.split('\n').map((p) => `<w:p><w:r><w:t>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  return z.generateAsync({ type: 'nodebuffer' });
}

/** Minimal single-page PDF with real text content. */
export function pdf(text: string) {
  const content = `BT /F1 12 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n'; const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

export async function zipOf(files: Record<string, Buffer | string>) {
  const z = new JSZip();
  for (const [n, d] of Object.entries(files)) z.file(n, d);
  return z.generateAsync({ type: 'nodebuffer' });
}
