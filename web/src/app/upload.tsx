import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, FileText, OctagonAlert } from 'lucide-react';
import { api } from '../api';
import { useT } from '../i18n';
import { Badge, buttonVariants, Dialog } from '../design-system/primitives';
import { FileDropZone, FileStages } from '../design-system/patterns';
import { FILE_PROCESSING, status } from '../design-system/status';
import { useSession } from './session';

export interface Uploaded { id: string; original_name: string; status: string; domain?: string | null; target_entity?: string | null; status_reason?: string | null }

/** Shared upload action: sends files and returns the created file records. */
export function useUpload() {
  const { notify, refreshCounters } = useSession();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const upload = async (files: File[], aiUse: boolean): Promise<Uploaded[]> => {
    const fd = new FormData();
    fd.append('aiUseAllowed', String(aiUse));
    for (const f of files) fd.append('file', f, f.name);
    setBusy(true);
    try {
      const r = await api('/intake/files', { form: fd });
      notify(`${r.files.length} ${t(r.files.length === 1 ? 'file received' : 'files received')}`);
      refreshCounters();
      return r.files;
    } catch (e) { notify((e as Error).message, 'error'); return []; } finally { setBusy(false); }
  };
  return { upload, busy };
}

/** Live processing list: polls real statuses until every file has finished processing. */
export function ProcessingList({ files, onDone }: { files: Uploaded[]; onDone?: () => void }) {
  const t = useT();
  const [items, setItems] = useState(files);
  useEffect(() => { setItems(files); }, [files]);
  const pending = items.some((f) => FILE_PROCESSING.has(f.status));
  useEffect(() => {
    if (!pending) { if (items.length) onDone?.(); return; }
    const i = setInterval(async () => {
      const next = await Promise.all(items.map((f) => (FILE_PROCESSING.has(f.status) ? api(`/intake/files/${f.id}`).catch(() => f) : f)));
      setItems(next);
    }, 1500);
    return () => clearInterval(i);
  }, [pending, items]);
  if (!items.length) return null;
  return (
    <ul className="grid gap-3" aria-live="polite">
      {items.map((f) => {
        const s = status('file', f.status);
        const Icon = f.status === 'imported' || f.status === 'ready_to_import' ? CircleCheck : f.status === 'failed' || f.status === 'rejected' ? OctagonAlert : FileText;
        return (
          <li key={f.id} className="grid gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.original_name}</span>
              <Badge tone={s.tone}>{t(s.label)}</Badge>
            </div>
            <FileStages statusValue={f.status} />
            {f.domain && !FILE_PROCESSING.has(f.status) && <p className="text-[0.8125rem] text-muted-foreground">{t('We think this is')}: <span className="font-medium text-foreground">{t(f.target_entity ? `${f.target_entity} records` : `${f.domain} document`)}</span></p>}
            {f.status_reason && ['failed', 'rejected', 'needs_review'].includes(f.status) && <p className="text-[0.8125rem] text-muted-foreground">{f.status_reason}</p>}
            {!FILE_PROCESSING.has(f.status) && <Link to={`/data/files/${f.id}`} className={buttonVariants({ variant: f.status === 'needs_review' || f.status === 'ready_to_import' ? 'primary' : 'secondary', size: 'sm' }) + ' justify-self-start no-underline'}>
              {t(f.status === 'needs_review' ? 'Review what we found' : f.status === 'ready_to_import' ? 'Check and add to your data' : 'Open')}
            </Link>}
          </li>
        );
      })}
    </ul>
  );
}

export function UploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const { upload, busy } = useUpload();
  const [aiUse, setAiUse] = useState(true);
  const [files, setFiles] = useState<Uploaded[]>([]);
  useEffect(() => { if (!open) setFiles([]); }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="lg" title={t('Add business information')} description={t('Sales exports, invoices, product lists, expense sheets, contracts, photos of receipts — any file.')}>
      <div className="grid gap-5">
        <FileDropZone compact busy={busy} aiUse={aiUse} onAiUse={setAiUse} onFiles={async (f) => { const r = await upload(f, aiUse); setFiles((cur) => [...r, ...cur]); }} />
        <ProcessingList files={files} />
      </div>
    </Dialog>
  );
}
