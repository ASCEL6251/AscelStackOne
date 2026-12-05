import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../liveApi';
import { useIsLive } from './session';
import { toast } from './ui';

/**
 * Live workspace client. Every call goes through the Rust bridge (`live_call`), which holds the session token,
 * allowlists the path and talks to the AscelStack One API. In the sample-data preview the same hooks operate on
 * local copies of the seed data, so pages behave identically.
 */
export type Resource = 'leads' | 'customers' | 'services' | 'quotations' | 'agreements' | 'projects' | 'tasks' | 'invoices'
  | 'payments' | 'expenses' | 'announcements' | 'campaigns' | 'approvals' | 'settings' | 'site_pages' | 'site_posts';
export type Versioned = { id: string; rev?: number };
type Query = [string, string][];

function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, query?: Query, body?: unknown) {
  return invoke<T>('live_call', { method, path, query: query?.length ? query : null, body: body ?? null });
}

export const workspace = {
  list: <T>(resource: Resource, options: { cursor?: string | null; q?: string } = {}) => {
    const query: Query = [];
    if (options.cursor) query.push(['cursor', options.cursor]);
    if (options.q) query.push(['q', options.q]);
    return call<{ records: T[]; nextCursor: string | null }>('GET', `/v1/r/${resource}`, query);
  },
  get: <T>(resource: Resource, id: string) => call<{ record: T }>('GET', `/v1/r/${resource}/${id}`).then((r) => r.record),
  create: <T>(resource: Resource, data: Record<string, unknown>) =>
    call<{ record: T }>('POST', `/v1/r/${resource}`, undefined, { id: crypto.randomUUID(), ...data }).then((r) => r.record),
  update: <T>(resource: Resource, row: { id: string; rev?: number }, data: Record<string, unknown>) =>
    call<{ record: T }>('PATCH', `/v1/r/${resource}/${row.id}`, undefined, { rev: row.rev, ...data }).then((r) => r.record),
  remove: (resource: Resource, row: { id: string; rev?: number }) =>
    call<null>('DELETE', `/v1/r/${resource}/${row.id}`, [['rev', String(row.rev ?? 1)]]),
  dashboard: () => call<Dashboard>('GET', '/v1/dashboard'),
  decide: <T>(id: string, decision: 'approve' | 'reject', note?: string) =>
    call<{ record: T }>('POST', `/v1/approvals/${id}/decision`, undefined, { decision, ...(note ? { note } : {}) }).then((r) => r.record),
  members: () => call<{ members: WorkspaceMember[] }>('GET', '/v1/members').then((r) => r.members),
  invite: (member: { email: string; name: string; title?: string; department?: string; discountLimit?: number }) =>
    call<{ status: string }>('POST', '/v1/members', undefined, { id: crypto.randomUUID(), ...member }),
  updateMember: (member: WorkspaceMember, data: Partial<Pick<WorkspaceMember, 'name' | 'title' | 'department' | 'discountLimit' | 'active'>>) =>
    call<null>('PATCH', `/v1/members/${member.id}`, undefined, { rev: member.rev, ...data }),
  permissions: () => call<{ resources: { name: string; writable: boolean; founderOnly: boolean }[]; permissions: Permission[] }>('GET', '/v1/permissions'),
  setPermission: (permission: Permission) => call<null>('PUT', '/v1/permissions', undefined, permission),
  audit: (cursor?: string | null) =>
    call<{ entries: AuditEntry[]; nextCursor: string | null }>('GET', '/v1/audit', cursor ? [['cursor', cursor]] : undefined),
};

export type Scope = 'none' | 'own' | 'all';
export type Permission = { resource: string; role: 'CTO' | 'CFO' | 'COO' | 'CMO' | 'Staff'; read: Scope; write: Scope; delete: boolean };
export type AuditEntry = { id: string; when: string; actor: string; action: string; resource: string | null; subject: string };
export type WorkspaceMember = {
  id: string; name: string; role: string; title: string | null; department: string | null; active: boolean;
  email?: string; invited?: boolean; discountLimit?: number; devices?: number; joined?: string; rev?: number;
};
export type Dashboard = {
  member: { id: string; name: string; role: string };
  leads?: { open: number; pipeline: number; converted: number; lost: number; dueToday: number; byStage: Record<string, number>; bySource: { name: string; value: number }[] };
  finance?: { outstanding: number; overdue: number; collectedThisMonth: number; months: { month: string; start: string; revenue: number; invoiced: number; expenses: number }[] };
  projects?: Record<string, number>;
  tasks?: { open: number; overdue: number; mine: number };
  approvals?: number;
  customers?: number;
};

/* Shape adjustments so live rows render in the same components as the sample data. */
const dash = (value: unknown) => (value === null || value === undefined || value === '' ? '—' : value);
const adapters: Partial<Record<Resource, (row: Record<string, unknown>) => Record<string, unknown>>> = {
  leads: (r) => ({ ...r, owner: r.owner ?? 'Unassigned', nextFollowUp: dash(r.nextFollowUp), contact: r.contact ?? '', phone: r.phone ?? '', email: r.email ?? '', city: r.city ?? '', service: r.service ?? '' }),
  customers: (r) => ({ ...r, gstin: dash(r.gstin), contact: r.contact ?? '', city: r.city ?? '', email: r.email ?? '', phone: r.phone ?? '' }),
  quotations: (r) => ({ ...r, owner: r.owner ?? '—', issued: dash(r.issued), validUntil: dash(r.validUntil) }),
  agreements: (r) => ({ ...r, owner: r.owner ?? '—' }),
  projects: (r) => ({ ...r, customer: dash(r.customer), lead: dash(r.lead), due: dash(r.due) }),
  tasks: (r) => ({ ...r, project: dash(r.project), assignee: r.assignee ?? 'Unassigned', due: dash(r.due), label: r.label ?? '', blockedBy: r.blockedBy ?? undefined }),
  invoices: (r) => ({ ...r, issued: dash(r.issued), due: dash(r.due), method: dash(r.method) }),
  expenses: (r) => ({ ...r, by: r.by ?? '—' }),
  announcements: (r) => ({ reads: 0, ...r, author: r.author ?? '—' }),
  approvals: (r) => ({ ...r, requester: r.requester ?? 'Website', amount: r.amount ?? undefined, version: 'v1',
    submitted: typeof r.submitted === 'string' ? r.submitted.slice(0, 16).replace('T', ' ') : r.submitted }),
};
export const adapt = <T,>(resource: Resource, row: unknown) => (adapters[resource]?.(row as Record<string, unknown>) ?? row) as T;

/* Lightweight change notifications so related lists refresh (e.g. a quotation creates an approval). */
const listeners = new Map<Resource, Set<() => void>>();
const related: Partial<Record<Resource, Resource[]>> = {
  quotations: ['approvals'], expenses: ['approvals'], approvals: ['quotations', 'expenses'], payments: ['invoices', 'customers'],
  invoices: ['customers'], tasks: ['projects'],
};
export function notifyChanged(resource: Resource) {
  for (const name of [resource, ...(related[resource] ?? [])]) listeners.get(name)?.forEach((reload) => reload());
}

export function useWorkspaceCall<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const live = useIsLive();
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: live });
  const reload = useCallback(async () => {
    if (!live) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      setState({ data: await load(), loading: false });
    } catch (error) {
      setState({ error: errorMessage(error), loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, ...deps]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...state, reload, live };
}

/**
 * Rows of one resource. Live: loads up to 500 rows from the API and saves through it.
 * Preview: works on a local copy of `seed`.
 */
export function useRecords<T extends Versioned>(resource: Resource, seed: T[]) {
  const live = useIsLive();
  const [rows, setRows] = useState<T[]>(live ? [] : seed);
  const [loading, setLoading] = useState(live);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  const reload = useCallback(async () => {
    if (!live) return;
    const current = ++generation.current;
    setLoading(true);
    try {
      const all: T[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 5; page++) {
        const result: { records: T[]; nextCursor: string | null } = await workspace.list<T>(resource, { cursor });
        all.push(...result.records.map((row) => adapt<T>(resource, row)));
        cursor = result.nextCursor;
        if (!cursor) break;
      }
      if (current === generation.current) { setRows(all); setError(null); }
    } catch (failure) {
      if (current === generation.current) setError(errorMessage(failure));
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [live, resource]);

  useEffect(() => {
    void reload();
    if (!live) return;
    const set = listeners.get(resource) ?? new Set();
    set.add(reload);
    listeners.set(resource, set);
    return () => { set.delete(reload); };
  }, [live, reload, resource]);

  /** Creates a record. In preview, `local` supplies the full sample row. Returns the saved row, or undefined on failure. */
  const create = useCallback(async (data: Record<string, unknown>, local?: Partial<T>) => {
    if (!live) {
      const row = { id: crypto.randomUUID(), rev: 1, ...data, ...local } as unknown as T;
      setRows((r) => [row, ...r]);
      return row;
    }
    try {
      const row = adapt<T>(resource, await workspace.create<T>(resource, data));
      setRows((r) => [row, ...r]);
      notifyChanged(resource);
      return row;
    } catch (failure) {
      toast(errorMessage(failure));
      return undefined;
    }
  }, [live, resource]);

  const update = useCallback(async (row: T, data: Record<string, unknown>, local?: Partial<T>) => {
    if (!live) {
      const next = { ...row, ...data, ...local } as T;
      setRows((r) => r.map((x) => (x.id === row.id ? next : x)));
      return next;
    }
    try {
      const next = adapt<T>(resource, await workspace.update<T>(resource, row, data));
      setRows((r) => r.map((x) => (x.id === row.id ? next : x)));
      notifyChanged(resource);
      return next;
    } catch (failure) {
      toast(errorMessage(failure));
      if (failure === 'conflict') void reload();
      return undefined;
    }
  }, [live, resource, reload]);

  const remove = useCallback(async (row: T) => {
    if (!live) {
      setRows((r) => r.filter((x) => x.id !== row.id));
      return true;
    }
    try {
      await workspace.remove(resource, row);
      setRows((r) => r.filter((x) => x.id !== row.id));
      notifyChanged(resource);
      return true;
    } catch (failure) {
      toast(errorMessage(failure));
      return false;
    }
  }, [live, resource]);

  return { rows, setRows, loading, error, reload, create, update, remove, live };
}

/** Rupees typed by a person → integer paise. */
export const toPaise = (rupees: string | number) => Math.round(Number(String(rupees).replace(/[^\d.]/g, '') || 0) * 100);
