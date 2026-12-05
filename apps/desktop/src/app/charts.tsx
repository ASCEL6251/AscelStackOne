import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useResolvedTheme, useSettings } from './store';
import { moneyShort } from './format';

type Palette = { series: string[]; grid: string; axis: string; surface: string; text: string; border: string };

let probe: HTMLSpanElement | null = null;
/** Resolve a CSS custom property (which may use var()/color-mix()) to a concrete rgb() string for SVG attributes. */
function resolve(name: string) {
  if (!probe) { probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe); }
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}

function read(): Palette {
  const v = resolve;
  return { series: [1, 2, 3, 4, 5, 6].map((i) => v('--chart-' + i)), grid: v('--border-subtle'), axis: v('--text-faint'), surface: v('--surface-raised'), text: v('--text'), border: v('--border') };
}

export function useChartPalette() {
  const theme = useResolvedTheme();
  const accent = useSettings((s) => s.accent);
  const [p, setP] = useState<Palette>(read);
  useEffect(() => { const id = requestAnimationFrame(() => setP(read())); return () => cancelAnimationFrame(id); }, [theme, accent]);
  return p;
}

const tooltipStyle = (p: Palette) => ({ background: p.surface, border: '1px solid ' + p.border, borderRadius: 6, fontSize: 12, color: p.text, boxShadow: 'none', padding: '6px 10px' });

type Series = { key: string; label: string; dashed?: boolean };
type Fmt = 'money' | 'number';
const tick = (fmt: Fmt) => (v: number) => fmt === 'money' ? moneyShort(v) : String(v);

export function TrendChart({ data, x, series, height = 220, fmt = 'money', kind = 'area' }: { data: Record<string, unknown>[]; x: string; series: Series[]; height?: number; fmt?: Fmt; kind?: 'area' | 'line' }) {
  const p = useChartPalette();
  const grid = useSettings((s) => s.chartGrid);
  const motion = !useSettings((s) => s.reduceMotion);
  const Chart = kind === 'area' ? AreaChart : LineChart;
  return <ResponsiveContainer width="100%" height={height}>
    <Chart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <defs>{series.map((s, i) => <linearGradient key={s.key} id={'g-' + s.key} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.series[i]} stopOpacity={0.18} /><stop offset="100%" stopColor={p.series[i]} stopOpacity={0} /></linearGradient>)}</defs>
      {grid && <CartesianGrid stroke={p.grid} vertical={false} />}
      <XAxis dataKey={x} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
      <YAxis tickFormatter={tick(fmt)} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
      <Tooltip contentStyle={tooltipStyle(p)} formatter={(v) => tick(fmt)(Number(v))} cursor={{ stroke: p.border }} />
      {series.map((s, i) => kind === 'area'
        ? <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={p.series[i]} strokeWidth={1.75} strokeDasharray={s.dashed ? '4 4' : undefined} fill={s.dashed ? 'none' : `url(#g-${s.key})`} isAnimationActive={motion} dot={false} />
        : <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={p.series[i]} strokeWidth={1.75} strokeDasharray={s.dashed ? '4 4' : undefined} isAnimationActive={motion} dot={false} />)}
    </Chart>
  </ResponsiveContainer>;
}

export function Bars({ data, x, series, height = 220, fmt = 'number', stacked, horizontal }: { data: Record<string, unknown>[]; x: string; series: Series[]; height?: number; fmt?: Fmt; stacked?: boolean; horizontal?: boolean }) {
  const p = useChartPalette();
  const grid = useSettings((s) => s.chartGrid);
  const motion = !useSettings((s) => s.reduceMotion);
  return <ResponsiveContainer width="100%" height={height}>
    <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
      {grid && <CartesianGrid stroke={p.grid} vertical={!!horizontal} horizontal={!horizontal} />}
      {horizontal ? <>
        <XAxis type="number" tickFormatter={tick(fmt)} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey={x} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={110} />
      </> : <>
        <XAxis dataKey={x} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={tick(fmt)} tick={{ fill: p.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
      </>}
      <Tooltip contentStyle={tooltipStyle(p)} formatter={(v) => tick(fmt)(Number(v))} cursor={{ fill: p.grid, opacity: 0.5 }} />
      {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={p.series[i]} stackId={stacked ? 'a' : undefined} radius={stacked ? 0 : 3} isAnimationActive={motion} maxBarSize={28} />)}
    </BarChart>
  </ResponsiveContainer>;
}

export function Donut({ data, height = 180 }: { data: { name: string; value: number }[]; height?: number }) {
  const p = useChartPalette();
  const motion = !useSettings((s) => s.reduceMotion);
  const total = data.reduce((a, d) => a + d.value, 0);
  return <div className="donut">
    <ResponsiveContainer width={height} height={height}>
      <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="96%" paddingAngle={1.5} stroke="none" isAnimationActive={motion}>
        {data.map((_, i) => <Cell key={i} fill={p.series[i % p.series.length]} />)}
      </Pie><Tooltip contentStyle={tooltipStyle(p)} /></PieChart>
    </ResponsiveContainer>
    <ul className="legend">{data.map((d, i) => <li key={d.name}><i style={{ background: p.series[i % p.series.length] }} />{d.name}<span>{Math.round((d.value / total) * 100)}%</span></li>)}</ul>
  </div>;
}

export function Spark({ values, height = 28 }: { values: number[]; height?: number }) {
  const p = useChartPalette();
  return <ResponsiveContainer width="100%" height={height}><LineChart data={values.map((v, i) => ({ i, v }))}><Line dataKey="v" stroke={p.series[0]} strokeWidth={1.5} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer>;
}
