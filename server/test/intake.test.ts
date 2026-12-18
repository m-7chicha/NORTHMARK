import { describe, expect, it } from 'vitest';
import { tx } from '../src/db/pool.js';
import { addMember, call, register } from './helpers.js';
import { docx, expensesXlsx, pdf, salesCsv, upload, work, zipOf } from './fixtures.js';
import { parseDate, parseMoney } from '../src/intake/mapping.js';

const fileOf = async (s: any, id: string) => (await call(s, 'GET', `/api/intake/files/${id}`)).body;

describe('universal AI intake', () => {
  it('normalises money and dates without guessing silently', () => {
    expect(parseMoney('1.234,56 €', 'USD')).toEqual({ value: 1234.56, currency: 'EUR' });
    expect(parseMoney('$1,234.50', 'CAD').value).toBe(1234.5);
    expect(parseMoney('(12.00)', 'USD').value).toBe(-12);
    expect(parseMoney('abc', 'USD').issue).toBeTruthy();
    expect(parseDate('31/12/2025', 'dmy').value).toBe('2025-12-31T00:00:00.000Z');
    expect(parseDate('31/02/2025', 'dmy').issue).toMatch(/invalid/);
  });

  it('accepts a CSV without a category, detects, classifies, validates and imports with lineage', async () => {
    const s = await register();
    const up = await upload(s, [{ name: 'export (3).json', data: salesCsv(), mime: 'application/json' }]);
    expect(up.status).toBe(202);
    const id = up.body.files[0].id;
    await work();
    let f = await fileOf(s, id);
    expect(f.detected_format).toBe('csv');
    expect(f.domain).toBe('sales');
    expect(f.target_entity).toBe('transaction');
    expect(['ready_to_import', 'needs_review']).toContain(f.status);
    // extension mismatch (.json holding CSV) is surfaced but not fatal
    expect(f.review_reasons.join(' ')).toMatch(/extension/);
    expect(f.events.map((e: any) => e.to_status)).toEqual(expect.arrayContaining(['received', 'security_check', 'format_detection', 'extracting', 'classifying', 'validating']));
    const imp = await call(s, 'POST', `/api/intake/files/${id}/import`, {});
    expect(imp.status).toBe(202);
    await work();
    f = await fileOf(s, id);
    expect(f.status).toBe('imported');
    const tx1 = await call(s, 'GET', '/api/data/transactions?limit=5');
    expect(tx1.body.total).toBeGreaterThan(100);
    expect(tx1.body.items[0].source_file_id).toBe(id);
    const hist = await call(s, 'GET', '/api/data/imports/history');
    expect(hist.body[0].source_file_id).toBe(id);
    expect(hist.body[0].imported_count).toBeGreaterThan(0);

    // Re-uploading the same file: never silently discarded; flagged as duplicate; rows skipped on import.
    const again = await upload(s, [{ name: 'sales.csv', data: salesCsv(), mime: 'text/csv' }]);
    await work();
    const f2 = await fileOf(s, again.body.files[0].id);
    expect(f2.status).toBe('needs_review');
    expect(f2.duplicate_of).toBe(id);
    expect(f2.recordStats.find((r: any) => r.status === 'duplicate').n).toBeGreaterThan(0);
  });

  it('extracts XLSX with an offset header row, DOCX, PDF and routes them to domains', async () => {
    const s = await register();
    const up = await upload(s, [
      { name: 'q3.xlsx', data: await expensesXlsx() },
      { name: 'agreement.docx', data: await docx('SERVICE AGREEMENT\nThis agreement is made between Acme Ltd and Beta Corp, hereby agreeing to the terms.\nGoverning law: France. Termination clause applies.') },
      { name: 'scan.pdf', data: pdf('INVOICE No 42 Bill to Acme. Subtotal 100 EUR VAT 20 EUR Amount due 120 EUR') },
    ]);
    expect(up.status).toBe(202);
    await work();
    const [x, d, p] = await Promise.all(up.body.files.map((f: any) => fileOf(s, f.id)));
    expect(x.detected_format).toBe('xlsx');
    expect(x.target_entity).toBe('expense');
    expect(x.domain).toBe('finance');
    expect(x.sensitive).toBe(true); // finance requires review
    expect(x.status).toBe('needs_review');
    expect(d.detected_format).toBe('docx');
    expect(d.domain).toBe('legal');
    expect(d.doc_type).toBe('contract');
    expect(d.extraction.entities.parties.length).toBeGreaterThan(0);
    expect(p.detected_format).toBe('pdf');
    expect(p.domain).toBe('finance');
    expect(p.doc_type).toBe('invoice');
  });

  it('rejects executables and reports unsupported/legacy formats with a reason', async () => {
    const s = await register();
    const elf = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]), Buffer.alloc(120)]);
    const up = await upload(s, [
      { name: 'invoice.pdf', data: elf },
      { name: 'run.csv', data: '#!/bin/sh\nrm -rf /\n' },
      { name: 'blob.bin', data: Buffer.from([0, 1, 2, 3, 0, 9, 8, 7]) },
    ]);
    await work();
    const [a, b, c] = await Promise.all(up.body.files.map((f: any) => fileOf(s, f.id)));
    expect(a.status).toBe('rejected');
    expect(a.status_reason).toMatch(/Security check failed/);
    expect(b.status).toBe('rejected');
    expect(c.status).toBe('failed');
    expect(c.status_reason).toMatch(/Unsupported/);
  });

  it('expands archives safely and processes each file', async () => {
    const s = await register();
    const z = await zipOf({ 'data/customers.csv': 'Name,Email,City\nAnna,anna@x.test,Lyon\nBob,bob@x.test,Paris\n', 'notes.txt': 'Meeting notes about our marketing campaign and audience engagement' });
    const up = await upload(s, [{ name: 'bundle.zip', data: z }]);
    await work();
    const f = await fileOf(s, up.body.files[0].id);
    expect(f.children).toHaveLength(2);
    const kids = await Promise.all(f.children.map((c: any) => fileOf(s, c.id)));
    expect(kids.find((k: any) => k.original_name === 'customers.csv').target_entity).toBe('customer');
  });

  it('lets users correct the mapping, and requires review permission for low-confidence files', async () => {
    const owner = await register();
    const emp = await addMember(owner, 'employee');
    const csv = 'Client,When,Paid\nAcme,2026-01-03,100\nBeta,2026-01-05,250\n';
    const up = await upload(emp, [{ name: 'misc.csv', data: csv }]);
    await work();
    let f = await fileOf(emp, up.body.files[0].id);
    expect(f.status).toBe('needs_review');
    // Employee may upload but not approve review-required imports.
    expect((await call(emp, 'POST', `/api/intake/files/${f.id}/import`, {})).status).toBe(403);
    const fix = await call(owner, 'PATCH', `/api/intake/files/${f.id}`, { targetEntity: 'transaction', mapping: { Client: 'customer_name', When: 'occurred_at', Paid: 'amount' } });
    expect(fix.status).toBe(200);
    f = await fileOf(owner, f.id);
    expect(f.target_entity).toBe('transaction');
    expect(f.classifier).toBe('user_correction');
    expect((await call(owner, 'POST', `/api/intake/files/${f.id}/import`, {})).status).toBe(202);
    await work();
    expect((await fileOf(owner, f.id)).status).toBe('imported');
    const audit = await call(owner, 'GET', `/api/admin/audit?targetType=file&targetId=${f.id}`);
    expect(audit.body.map((a: any) => a.action)).toEqual(expect.arrayContaining(['intake.uploaded', 'intake.corrected', 'intake.import_requested', 'intake.imported']));
  });

  it('isolates files and records between tenants and hides sensitive files from non-reviewers', async () => {
    const a = await register();
    const b = await register();
    const up = await upload(a, [{ name: 'q3.xlsx', data: await expensesXlsx() }]);
    await work();
    const id = up.body.files[0].id;
    expect((await call(b, 'GET', `/api/intake/files/${id}`)).status).toBe(404);
    expect((await call(b, 'GET', `/api/intake/files/${id}/original`)).status).toBe(404);
    expect((await call(b, 'GET', '/api/intake/files')).body.items).toHaveLength(0);
    const emp = await addMember(a, 'employee');
    expect((await call(emp, 'GET', `/api/intake/files/${id}`)).status).toBe(404); // sensitive finance file
    const rows = await tx({ tenantId: b.tenantId }, (db) => db.query('SELECT * FROM uploaded_files'));
    expect(rows.rowCount).toBe(0);
  });

  it('rolls back an imported dataset with an audit trail', async () => {
    const s = await register();
    const up = await upload(s, [{ name: 'c.csv', data: 'Name,Email\nAnna,anna@x.test\nBob,bob@x.test\n' }]);
    await work();
    const fid = up.body.files[0].id;
    // Name+Email alone is ambiguous (customer vs supplier) → needs review; the user confirms the type.
    expect((await fileOf(s, fid)).status).toBe('needs_review');
    await call(s, 'PATCH', `/api/intake/files/${fid}`, { targetEntity: 'customer' });
    await call(s, 'POST', `/api/intake/files/${fid}/import`, {});
    await work();
    const ds = (await call(s, 'GET', '/api/data/imports/history')).body[0];
    const r = await call(s, 'POST', `/api/data/imports/${ds.id}/rollback`, { reason: 'wrong file' });
    expect(r.body.counts.customers).toBe(2);
    expect((await call(s, 'GET', '/api/data/customers')).body.total).toBe(0);
  });
});

describe('OCR and legacy formats', () => {
  it('reads text from an image with the bundled OCR engine (no system install)', async () => {
    const { execFileSync } = await import('node:child_process');
    const { mkdtempSync, readFileSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'sgi-ocr-test-'));
    writeFileSync(join(dir, 'a.pdf'), pdf('INVOICE Total due 120 EUR'));
    execFileSync('pdftoppm', ['-r', '150', '-png', '-singlefile', join(dir, 'a.pdf'), join(dir, 'scan')]);
    const s = await register();
    const up = await upload(s, [{ name: 'photo.png', data: readFileSync(join(dir, 'scan.png')) }]);
    await work();
    const f = await fileOf(s, up.body.files[0].id);
    expect(f.detected_format).toBe('image');
    expect(f.extraction.text).toMatch(/INVOICE/i);
    expect(f.domain).toBe('finance');
  }, 180000);

  it('reports legacy Office files clearly when no converter is configured', async () => {
    const s = await register();
    const cfb = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(1024)]);
    const up = await upload(s, [{ name: 'old.xls', data: cfb }]);
    await work();
    const f = await fileOf(s, up.body.files[0].id);
    expect(f.status).toBe('failed');
    expect(f.status_reason).toMatch(/LibreOffice/);
  });
});
