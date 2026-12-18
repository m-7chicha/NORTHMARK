/**
 * Business charts (Recharts), themed by CSS tokens so they work in light and dark.
 * Charts only ever render real series; with no data they render nothing (callers show an empty state).
 * Loaded lazily via ChartsLazy to keep Recharts out of the first bundle.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const axis = { stroke: 'var(--muted-foreground)', fontSize: 12, tickLine: false, axisLine: false } as const;
const fmt = (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });

function TipBox({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-surface-raised px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">{label}</p>
      {payload.map((p: any) => <p key={p.dataKey} className="num text-muted-foreground">{p.name}: <span className="font-semibold text-foreground">{fmt(p.value)}{unit ? ` ${unit}` : ''}</span></p>)}
    </div>
  );
}

export function TrendChart({ data, x, y, name, unit, height = 240 }: { data: any[]; x: string; y: string; name: string; unit?: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`${name}: ${data.map((d) => `${d[x]} ${fmt(d[y])}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey={x} {...axis} />
          <YAxis {...axis} width={56} tickFormatter={fmt} />
          <Tooltip content={<TipBox unit={unit} />} cursor={{ stroke: 'var(--border)' }} />
          <Area type="monotone" dataKey={y} name={name} stroke="var(--chart-1)" strokeWidth={2} fill="url(#trendFill)" dot={false} activeDot={{ r: 4, fill: 'var(--chart-1)' }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({ data, x, y, name, unit, height }: { data: any[]; x: string; y: string; name: string; unit?: string; height?: number }) {
  const h = height ?? Math.max(120, data.length * 36 + 16);
  const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];
  return (
    <div style={{ height: h }} role="img" aria-label={`${name}: ${data.map((d) => `${d[x]} ${fmt(d[y])}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
          <XAxis type="number" {...axis} tickFormatter={fmt} />
          <YAxis type="category" dataKey={x} {...axis} width={120} tick={{ fill: 'var(--foreground)', fontSize: 12 }} />
          <Tooltip content={<TipBox unit={unit} />} cursor={{ fill: 'var(--surface-secondary)' }} />
          <Bar dataKey={y} name={name} radius={[0, 4, 4, 0]} barSize={18} isAnimationActive={false}>
            {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
