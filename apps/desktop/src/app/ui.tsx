import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { create } from 'zustand';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronsUpDown, Inbox, Search, X, type LucideIcon } from 'lucide-react';
import { initials } from './format';

export function cx(...parts: (string | false | null | undefined)[]) { return parts.filter(Boolean).join(' '); }

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: LucideIcon; size?: 'sm' | 'md'; kbd?: string };
export function Button({ variant = 'secondary', icon: Icon, size = 'md', kbd, className, children, ...rest }: BtnProps) {
  return <button type="button" className={cx('btn', 'btn-' + variant, size === 'sm' && 'btn-sm', !children && 'btn-icon', className)} {...rest}>
    {Icon && <Icon size={size === 'sm' ? 13 : 14} strokeWidth={2} />}{children}{kbd && <kbd>{kbd}</kbd>}
  </button>;
}

const toneMap: Record<string, string> = {
  // green
  Active: 'green', Approved: 'green', Paid: 'green', Accepted: 'green', Converted: 'green', Executed: 'green', Signed: 'green', Healthy: 'green', Verified: 'green', Delivered: 'green', Present: 'green', Processed: 'green', approved: 'green', Success: 'green', Done: 'green', 'Payment Received': 'green', 'Agreement Signed': 'green', 'Checked in': 'green',
  // blue
  Sent: 'blue', 'In progress': 'blue', 'In Progress': 'blue', Onboarding: 'blue', Scheduled: 'blue', Uploading: 'blue', 'Meeting Scheduled': 'blue', 'Quotation Sent': 'blue', Contacted: 'blue', Deploying: 'blue', Invited: 'blue', 'In review': 'blue', Review: 'blue',
  // amber
  'Pending Approval': 'amber', Pending: 'amber', 'Partially paid': 'amber', 'Pending Signatory': 'amber', Warning: 'amber', 'At risk': 'amber', 'On leave': 'amber', Negotiation: 'amber', Interested: 'amber', pending: 'amber', Degraded: 'amber', 'In review ': 'amber', Leave: 'amber', 'On hold': 'amber', High: 'amber', Medium: 'neutral',
  // red
  Rejected: 'red', Overdue: 'red', Failed: 'red', Suspended: 'red', revoked: 'red', Lost: 'red', Urgent: 'red', Disconnected: 'red', Cancelled: 'red',
};
export const toneOf = (s: string) => toneMap[s] ?? 'neutral';

export function Badge({ children, tone, dot = true }: { children: ReactNode; tone?: string; dot?: boolean }) {
  const t = tone ?? (typeof children === 'string' ? toneOf(children) : 'neutral');
  return <span className={'badge tone-' + t}>{dot && <i />}{children}</span>;
}

export function Card({ title, subtitle, actions, children, className, flush }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return <section className={cx('card', flush && 'card-flush', className)}>
    {(title || actions) && <header className="card-head"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="card-actions">{actions}</div>}</header>}
    <div className="card-body">{children}</div>
  </section>;
}

export function Kpi({ label, value, delta, hint, icon: Icon, invert }: { label: string; value: ReactNode; delta?: number; hint?: string; icon?: LucideIcon; invert?: boolean }) {
  const good = delta === undefined ? undefined : invert ? delta < 0 : delta >= 0;
  return <div className="kpi">
    <div className="kpi-label">{Icon && <Icon size={13} />}{label}</div>
    <div className="kpi-value">{value}</div>
    <div className="kpi-foot">
      {delta !== undefined && <span className={good ? 'delta up' : 'delta down'}>{delta >= 0 ? <ArrowUp size={11} /> : <ArrowDown size={11} />}{Math.abs(delta)}%</span>}
      {hint && <span className="muted">{hint}</span>}
    </div>
  </div>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly (T | { key: T; label: string; count?: number })[]; value: T; onChange: (v: T) => void }) {
  return <div className="tabs" role="tablist">
    {tabs.map((t) => {
      const key = (typeof t === 'string' ? t : t.key) as T;
      const label = typeof t === 'string' ? t : t.label;
      const count = typeof t === 'string' ? undefined : t.count;
      return <button key={key} role="tab" aria-selected={value === key} className={value === key ? 'tab active' : 'tab'} onClick={() => onChange(key)}>{label}{count !== undefined && <span className="tab-count">{count}</span>}</button>;
    })}
  </div>;
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly { key: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map(({ key, label: l, icon: Icon }) => <button key={key} role="radio" aria-checked={value === key} className={value === key ? 'on' : ''} onClick={() => onChange(key)}>{Icon && <Icon size={13} />}{l}</button>)}
  </div>;
}

export function Avatar({ name, size = 22 }: { name: string; size?: number }) {
  const hue = useMemo(() => [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360, [name]);
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, ['--h' as string]: hue }} title={name}>{initials(name)}</span>;
}

export function AvatarStack({ names }: { names: string[] }) {
  return <span className="avatar-stack">{names.slice(0, 4).map((n) => <Avatar key={n} name={n} size={20} />)}</span>;
}

export function Progress({ value, tone }: { value: number; tone?: string }) {
  return <span className={'progress tone-' + (tone ?? (value >= 100 ? 'green' : 'accent'))}><i style={{ width: Math.min(100, value) + '%' }} /></span>;
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return <div className="page-header">
    <div>{eyebrow && <p className="eyebrow-sm">{eyebrow}</p>}<h1 tabIndex={-1} data-page-title>{title}</h1>{subtitle && <p className="page-sub">{subtitle}</p>}</div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>;
}

export function SearchInput({ value, onChange, placeholder = 'Search…', autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean }) {
  return <label className="search-input"><Search size={14} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label={placeholder} />{value && <button aria-label="Clear search" onClick={() => onChange('')}><X size={12} /></button>}</label>;
}

export function Toolbar({ children }: { children: ReactNode }) { return <div className="toolbar">{children}</div>; }

export function Select({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: readonly (string | { value: string; label: string })[]; label?: string; className?: string }) {
  return <select className={cx('select', className)} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
    {options.map((o) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>;
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={cx('field-row', wide && 'wide')}><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={checked} aria-label={label} className={checked ? 'switch on' : 'switch'} onClick={() => onChange(!checked)}><i /></button>;
}

export function EmptyState({ icon: Icon = Inbox, title, body, action }: { icon?: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={18} /></span><strong>{title}</strong>{body && <p>{body}</p>}{action}</div>;
}

export function ErrorState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return <div className="empty-state error"><span className="empty-icon"><AlertTriangle size={18} /></span><strong>{title}</strong>{body && <p>{body}</p>}{action}</div>;
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return <div className="skeleton-page" aria-busy="true" aria-label="Loading">
    <div className="sk sk-title" />
    <div className="sk-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="sk sk-kpi" />)}</div>
    <div className="sk sk-chart" />
    {Array.from({ length: rows }, (_, i) => <div key={i} className="sk sk-row" style={{ width: 100 - (i % 3) * 8 + '%' }} />)}
  </div>;
}

export type Column<T> = { key: string; header: string; render: (row: T) => ReactNode; sort?: (row: T) => string | number; align?: 'right' | 'center'; width?: number | string; hideBelow?: number };

export function DataTable<T extends { id: string }>({ rows, columns, onRowClick, empty, selected, dense }: { rows: T[]; columns: Column<T>[]; onRowClick?: (row: T) => void; empty?: ReactNode; selected?: string; dense?: boolean }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    return [...rows].sort((a, b) => { const x = col.sort!(a), y = col.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [rows, sort, columns]);
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing here yet" body="Try changing filters or search." />}</>;
  return <div className="table-scroll" role="region" aria-label="Table" tabIndex={0}>
    <table className={cx('table', dense && 'dense')}>
      <thead><tr>{columns.map((c) => <th key={c.key} style={{ width: c.width, textAlign: c.align }} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
        {c.sort ? <button className="th-sort" onClick={() => setSort((s) => s?.key === c.key ? (s.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 })}>{c.header}{sort?.key === c.key ? (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />) : <ChevronsUpDown size={11} className="faint" />}</button> : c.header}
      </th>)}</tr></thead>
      <tbody>{sorted.map((row) => <tr key={row.id} className={cx(onRowClick && 'clickable', selected === row.id && 'selected')} onClick={onRowClick ? () => onRowClick(row) : undefined}
        onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row); } : undefined} tabIndex={onRowClick ? 0 : undefined}>
        {columns.map((c) => <td key={c.key} style={{ textAlign: c.align }}>{c.render(row)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} className={cx('modal', wide && 'wide')} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={title}>
    {open && <>
      <header className="modal-head"><h2>{title}</h2><Button variant="ghost" icon={X} onClick={onClose} aria-label="Close" /></header>
      <div className="modal-body">{children}</div>
      {footer && <footer className="modal-foot">{footer}</footer>}
    </>}
  </dialog>;
}

export function Drawer({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return <aside className="drawer" aria-label="Details">
    <header className="drawer-head"><h2>{title}</h2><div className="row gap-4">{actions}<Button variant="ghost" icon={X} onClick={onClose} aria-label="Close panel" /></div></header>
    <div className="drawer-body">{children}</div>
  </aside>;
}

export function Props({ items }: { items: [string, ReactNode][] }) {
  return <dl className="props">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

type Toast = { id: number; text: string; tone?: 'ok' | 'warn' | 'err' };
export const useToasts = create<{ toasts: Toast[]; push: (text: string, tone?: Toast['tone']) => void; drop: (id: number) => void }>()((set) => ({
  toasts: [],
  push: (text, tone = 'ok') => { const id = Date.now() + Math.random(); set((s) => ({ toasts: [...s.toasts, { id, text, tone }] })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3200); },
  drop: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
export const toast = (text: string, tone?: Toast['tone']) => useToasts.getState().push(text, tone);

export function Toasts() {
  const { toasts, drop } = useToasts();
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={'toast ' + (t.tone ?? 'ok')}><span>{t.text}</span><button onClick={() => drop(t.id)} aria-label="Dismiss"><X size={12} /></button></div>)}</div>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return <div className="stat"><span className="muted">{label}</span><strong>{value}</strong>{sub && <small className="muted">{sub}</small>}</div>;
}

export function Kbd({ children }: { children: ReactNode }) { return <kbd className="kbd">{children}</kbd>; }

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const mod = isMac ? '⌘' : 'Ctrl';
