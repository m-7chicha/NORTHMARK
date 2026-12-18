/**
 * DataTable — the one table experience used everywhere (TanStack Table v8).
 * Search, plain-language filters (advanced ones behind a toggle), sorting, pagination, column
 * visibility and resizing, optional grouping, row selection with bulk actions, CSV export,
 * and loading / empty / error states. State lives in the URL so returning to a list keeps the view.
 * Client mode: pass `data`. Server mode: pass `fetchPage` (search and paging run on the server).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  flexRender, getCoreRowModel, getExpandedRowModel, getFilteredRowModel, getGroupedRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type Row, type RowSelectionState, type SortingState, type VisibilityState,
} from '@tanstack/react-table';
import { Menu as BMenu } from '@base-ui/react/menu';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Columns3, Download, ListFilter, Search, X } from 'lucide-react';
import { useT } from '../i18n';
import { cn } from './cn';
import { Alert, Button, buttonVariants, Select, Skeleton } from './primitives';

export interface FilterDef { id: string; label: string; options: { value: string; label: string }[]; advanced?: boolean }

export interface DataTableProps<T> {
  columns: ColumnDef<T, any>[];
  data?: T[] | null;
  fetchPage?: (p: { limit: number; offset: number; q: string; filters: Record<string, string> }) => Promise<{ items: T[]; total: number }>;
  loading?: boolean;
  error?: unknown;
  empty: ReactNode;
  stateKey: string;
  searchPlaceholder?: string;
  filters?: FilterDef[];
  onRowClick?: (row: T) => void;
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  exportName?: string;
  pageSize?: number;
  getRowId?: (row: T) => string;
  groupable?: { id: string; label: string }[];
  toolbar?: ReactNode;
  reloadKey?: unknown;
  dense?: boolean;
  /** Columns hidden until the person turns them on with "Choose columns" (simpler first view). */
  defaultHidden?: string[];
}

function useUrlState(key: string) {
  const [sp, setSp] = useSearchParams();
  const get = (k: string) => sp.get(`${key}.${k}`) ?? '';
  const set = (patch: Record<string, string | null>) => setSp((prev) => {
    const n = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === '') n.delete(`${key}.${k}`); else n.set(`${key}.${k}`, v); }
    return n;
  }, { replace: true });
  return { get, set, sp };
}

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function DataTable<T extends Record<string, any>>(p: DataTableProps<T>) {
  const t = useT();
  const url = useUrlState(p.stateKey);
  const pageSize = p.pageSize ?? 25;
  const page = Number(url.get('page') || 0);
  const q = url.get('q');
  const sortParam = url.get('sort');
  const sorting = useMemo<SortingState>(() => (sortParam ? [{ id: sortParam.replace(/^-/, ''), desc: sortParam.startsWith('-') }] : []), [sortParam]);
  const filterValues = Object.fromEntries((p.filters ?? []).map((f) => [f.id, url.get(`f.${f.id}`)]).filter(([, v]) => v));
  const [qDraft, setQDraft] = useState(q);
  const [visibility, setVisibility] = useState<VisibilityState>(() => { const dflt = Object.fromEntries((p.defaultHidden ?? []).map((c) => [c, false])); try { const saved = localStorage.getItem(`cols.${p.stateKey}`); return saved ? JSON.parse(saved) : dflt; } catch { return dflt; } });
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [grouping, setGrouping] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(Object.keys(filterValues).some((k) => p.filters?.find((f) => f.id === k)?.advanced));
  const [server, setServer] = useState<{ items: T[]; total: number } | null>(null);
  const [serverErr, setServerErr] = useState<unknown>(null);
  const [serverLoading, setServerLoading] = useState(!!p.fetchPage);

  useEffect(() => { setQDraft(q); }, [q]);
  useEffect(() => { const h = setTimeout(() => { if (qDraft !== q) url.set({ q: qDraft, page: null }); }, 300); return () => clearTimeout(h); }, [qDraft]);
  // Only a choice the person made is remembered; until then the persona's default columns apply (and follow the detail level).
  const hiddenKey = (p.defaultHidden ?? []).join(',');
  useEffect(() => { try { if (!localStorage.getItem(`cols.${p.stateKey}`)) setVisibility(Object.fromEntries((p.defaultHidden ?? []).map((c) => [c, false]))); } catch { /* storage unavailable */ } }, [hiddenKey, p.stateKey]);
  const chooseColumns = (u: VisibilityState | ((old: VisibilityState) => VisibilityState)) => setVisibility((old) => {
    const next = typeof u === 'function' ? u(old) : u;
    try { localStorage.setItem(`cols.${p.stateKey}`, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });

  const filterKey = JSON.stringify(filterValues);
  useEffect(() => {
    if (!p.fetchPage) return;
    let live = true;
    setServerLoading(true);
    p.fetchPage({ limit: pageSize, offset: page * pageSize, q, filters: filterValues })
      .then((r) => { if (live) { setServer(r); setServerErr(null); } }, (e) => { if (live) setServerErr(e); })
      .finally(() => { if (live) setServerLoading(false); });
    return () => { live = false; };
  }, [p.fetchPage, page, q, filterKey, p.reloadKey]);

  const rows = useMemo(() => {
    if (p.fetchPage) return server?.items ?? [];
    let d = p.data ?? [];
    for (const [k, v] of Object.entries(filterValues)) d = d.filter((r) => String(r[k] ?? '') === v);
    return d;
  }, [p.data, server, filterKey]);

  const table = useReactTable<T>({
    data: rows, columns: p.columns,
    state: { sorting, columnVisibility: visibility, rowSelection: selection, grouping, globalFilter: p.fetchPage ? '' : q, pagination: { pageIndex: p.fetchPage ? 0 : page, pageSize: p.fetchPage ? rows.length || pageSize : pageSize } },
    onSortingChange: (u) => { const n = typeof u === 'function' ? u(sorting) : u; url.set({ sort: n[0] ? `${n[0].desc ? '-' : ''}${n[0].id}` : null }); },
    onColumnVisibilityChange: chooseColumns, onRowSelectionChange: setSelection, onGroupingChange: setGrouping,
    getRowId: p.getRowId ? (r) => p.getRowId!(r) : (r: any, i) => String(r.id ?? i),
    enableRowSelection: !!p.bulkActions, enableColumnResizing: true, columnResizeMode: 'onChange',
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: p.fetchPage ? undefined : getPaginationRowModel(), getGroupedRowModel: getGroupedRowModel(), getExpandedRowModel: getExpandedRowModel(),
    manualPagination: !!p.fetchPage, autoResetExpanded: false, autoResetPageIndex: false,
  });

  const total = p.fetchPage ? server?.total ?? 0 : table.getFilteredRowModel().rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const loading = p.fetchPage ? serverLoading && !server : p.loading;
  const error = p.fetchPage ? serverErr : p.error;
  const selected = table.getSelectedRowModel().rows.map((r) => r.original);
  const activeFilters = Object.keys(filterValues).length + (q ? 1 : 0);

  const exportCsv = () => {
    const cols = table.getVisibleLeafColumns().filter((c) => c.id !== '_select' && c.id !== '_actions');
    const src = table.getFilteredRowModel().rows;
    const lines = [cols.map((c) => csvCell(typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id)).join(','),
      ...src.map((r) => cols.map((c) => csvCell((c.columnDef.meta as any)?.exportValue?.(r.original) ?? r.getValue(c.id))).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `${p.exportName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  const basic = (p.filters ?? []).filter((f) => !f.advanced);
  const advanced = (p.filters ?? []).filter((f) => f.advanced);
  const renderFilter = (f: FilterDef) => (
    <div key={f.id} className="w-full sm:w-48">
      <Select aria-label={t(f.label)} value={filterValues[f.id] ?? ''} onChange={(e) => url.set({ [`f.${f.id}`]: e.target.value || null, page: null })}>
        <option value="">{t(f.label)}: {t('All')}</option>
        {f.options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
      </Select>
    </div>
  );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={qDraft} onChange={(e) => setQDraft(e.target.value)} placeholder={t(p.searchPlaceholder ?? 'Search')} aria-label={t(p.searchPlaceholder ?? 'Search')}
            className="h-9 w-full rounded-md border border-input bg-surface ps-9 pe-3 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring" />
        </div>
        {basic.map(renderFilter)}
        {advanced.length > 0 && <Button variant="ghost" onClick={() => setShowAdvanced(!showAdvanced)} aria-expanded={showAdvanced}><ListFilter />{t('More filters')}</Button>}
        {activeFilters > 0 && <Button variant="ghost" onClick={() => { setQDraft(''); url.set({ q: null, page: null, ...Object.fromEntries((p.filters ?? []).map((f) => [`f.${f.id}`, null])) }); }}><X />{t('Clear')}</Button>}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {p.toolbar}
          {p.groupable && p.groupable.length > 0 && (
            <div className="w-44"><Select aria-label={t('Group by')} value={grouping[0] ?? ''} onChange={(e) => setGrouping(e.target.value ? [e.target.value] : [])}>
              <option value="">{t('No grouping')}</option>{p.groupable.map((g) => <option key={g.id} value={g.id}>{t('Group by')} {t(g.label)}</option>)}
            </Select></div>
          )}
          <BMenu.Root>
            <BMenu.Trigger className={buttonVariants({ variant: 'ghost', size: 'icon' })} aria-label={t('Choose columns')} title={t('Choose columns')}><Columns3 /></BMenu.Trigger>
            <BMenu.Portal><BMenu.Positioner sideOffset={6} align="end" className="z-50"><BMenu.Popup className="min-w-52 rounded-lg border border-border bg-surface-raised p-1 shadow-lg outline-none">
              <p className="px-3 py-2 text-xs font-medium text-muted-foreground">{t('Show columns')}</p>
              {table.getAllLeafColumns().filter((c) => c.getCanHide() && c.id !== '_select' && c.id !== '_actions').map((c) => (
                <BMenu.CheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(!!v)} closeOnClick={false}
                  className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface-secondary">
                  <span className={cn('grid size-4 place-items-center rounded border', c.getIsVisible() ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>{c.getIsVisible() && '✓'}</span>
                  {typeof c.columnDef.header === 'string' ? t(c.columnDef.header) : c.id}
                </BMenu.CheckboxItem>
              ))}
            </BMenu.Popup></BMenu.Positioner></BMenu.Portal>
          </BMenu.Root>
          {p.exportName && !p.fetchPage && <Button variant="ghost" onClick={exportCsv} disabled={!total}><Download />{t('Export')}</Button>}
        </div>
      </div>
      {showAdvanced && advanced.length > 0 && <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-surface-secondary p-3">{advanced.map(renderFilter)}</div>}
      {selected.length > 0 && p.bulkActions && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary-soft px-4 py-2" role="region" aria-label={t('Bulk actions')}>
          <span className="num text-sm font-medium text-primary-text">{selected.length} {t('selected')}</span>
          {p.bulkActions(selected, () => setSelection({}))}
          <Button variant="ghost" size="sm" onClick={() => setSelection({})}>{t('Clear selection')}</Button>
        </div>
      )}

      {error ? <Alert tone="critical" title={t('This list could not be loaded')}>{(error as Error).message}</Alert> : loading ? (
        <div className="grid gap-2 rounded-lg border border-border bg-surface p-4" aria-busy>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : !total ? (
        activeFilters ? <div className="rounded-lg border border-border bg-surface px-6 py-10 text-center text-sm text-muted-foreground">{t('Nothing matches these filters.')} <button className="cursor-pointer font-medium text-primary-text underline" onClick={() => { setQDraft(''); url.set({ q: null, ...Object.fromEntries((p.filters ?? []).map((f) => [`f.${f.id}`, null])) }); }}>{t('Clear filters')}</button></div> : <>{p.empty}</>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm" style={{ minWidth: table.getTotalSize() }}>
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>{hg.headers.map((h) => {
                    const sorted = h.column.getIsSorted();
                    return (
                      <th key={h.id} style={{ width: h.getSize() }} className={cn('group relative h-10 border-b border-border px-3 align-middle text-[0.6875rem] font-semibold uppercase tracking-[0.04em] text-muted-foreground', (h.column.columnDef.meta as any)?.align === 'end' ? 'text-end' : 'text-start')}
                        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}>
                        {h.isPlaceholder ? null : h.column.getCanSort() ? (
                          <button className="inline-flex min-h-8 cursor-pointer items-center gap-1 hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                            {typeof h.column.columnDef.header === 'string' ? t(h.column.columnDef.header) : flexRender(h.column.columnDef.header, h.getContext())}
                            {sorted === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : sorted === 'desc' ? <ArrowDown className="size-3.5" aria-hidden /> : <ChevronsUpDown className="size-3.5 opacity-40" aria-hidden />}
                          </button>
                        ) : typeof h.column.columnDef.header === 'string' ? (h.column.columnDef.header ? t(h.column.columnDef.header) : <span className="sr-only">{t('Actions')}</span>) : flexRender(h.column.columnDef.header, h.getContext())}
                        {h.column.getCanResize() && <span onMouseDown={h.getResizeHandler()} onTouchStart={h.getResizeHandler()} className="absolute inset-y-2 end-0 hidden w-1 cursor-col-resize rounded bg-border opacity-0 group-hover:opacity-100 md:block" aria-hidden />}
                      </th>
                    );
                  })}</tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((r: Row<T>) => (
                  <tr key={r.id} onClick={p.onRowClick && !r.getIsGrouped() ? () => p.onRowClick!(r.original) : undefined}
                    onKeyDown={p.onRowClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) p.onRowClick!(r.original); } : undefined}
                    tabIndex={p.onRowClick ? 0 : undefined}
                    className={cn('border-b border-border last:border-0 transition-colors duration-100', p.onRowClick && 'cursor-pointer hover:bg-surface-secondary/70 focus-visible:bg-surface-secondary focus-visible:outline-none', r.getIsSelected() && 'bg-primary-soft/60')}>
                    {r.getIsGrouped() ? (
                      <td colSpan={r.getVisibleCells().length} className="bg-surface-secondary/40 px-3 py-2">
                        <button className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold" onClick={r.getToggleExpandedHandler()} aria-expanded={r.getIsExpanded()}>
                          <ChevronRight className={cn('size-4 transition-transform rtl:-scale-x-100', r.getIsExpanded() && 'rotate-90 rtl:rotate-90')} aria-hidden />{String(r.groupingValue ?? '—')} <span className="num font-normal text-muted-foreground">({r.subRows.length})</span>
                        </button>
                      </td>
                    ) : r.getVisibleCells().map((c) => (
                      <td key={c.id} className={cn('px-3 align-middle', p.dense ? 'py-1.5' : 'py-2.5', (c.column.columnDef.meta as any)?.align === 'end' && 'num text-end')}>{c.getIsPlaceholder() ? null : flexRender(c.column.columnDef.cell, c.getContext())}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-[0.8125rem] text-muted-foreground">
            <span className="num">{Math.min(total, page * pageSize + 1)}–{Math.min(total, (page + 1) * pageSize)} {t('of')} {total}</span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" disabled={page === 0} onClick={() => url.set({ page: String(page - 1) })} aria-label={t('Previous page')}><ChevronLeft className="rtl:-scale-x-100" /></Button>
              <span className="num px-2">{page + 1} / {pages}</span>
              <Button variant="ghost" size="icon-sm" disabled={page + 1 >= pages} onClick={() => url.set({ page: String(page + 1) })} aria-label={t('Next page')}><ChevronRight className="rtl:-scale-x-100" /></Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Checkbox column for row selection. */
export function selectColumn<T>(): ColumnDef<T, any> {
  return {
    id: '_select', size: 44, enableSorting: false, enableHiding: false, enableResizing: false,
    header: ({ table }) => <input type="checkbox" aria-label="Select all" className="size-4 cursor-pointer accent-[var(--primary)]" checked={table.getIsAllPageRowsSelected()} onChange={table.getToggleAllPageRowsSelectedHandler()} />,
    cell: ({ row }) => <input type="checkbox" aria-label="Select row" className="size-4 cursor-pointer accent-[var(--primary)]" checked={row.getIsSelected()} onClick={(e) => e.stopPropagation()} onChange={row.getToggleSelectedHandler()} />,
  };
}
