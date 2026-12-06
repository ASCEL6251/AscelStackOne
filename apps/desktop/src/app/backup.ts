import { invoke } from '@tauri-apps/api/core';
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { errorMessage } from '../liveApi';
import { useIsLive, useSession } from './session';
import { toast } from './ui';
import { workspace, type Resource } from './workspace';

/**
 * Local folder backups. The connected folder, formats and schedule are stored on this device.
 * Data is read through the same authenticated API the app uses, so a backup contains exactly
 * what the signed-in member is allowed to see, and files are written by the Rust side
 * (`backup_*` commands) into `<folder>/AscelStack One Backups/<date time>/`.
 */

export type Schedule = 'off' | 'hourly' | 'six' | 'daily' | 'weekly';
export type BackupEntry = { name: string; path: string; created_at: string; records: number; datasets: number; bytes: number; member: string };
export type FolderStatus = { exists: boolean; writable: boolean; backups: number };

const scheduleMs: Record<Schedule, number> = {
  off: 0, hourly: 3_600_000, six: 6 * 3_600_000, daily: 24 * 3_600_000, weekly: 7 * 24 * 3_600_000,
};
export const scheduleOptions: { value: Schedule; label: string }[] = [
  { value: 'off', label: 'Off (manual only)' }, { value: 'hourly', label: 'Every hour' }, { value: 'six', label: 'Every 6 hours' },
  { value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Every week' },
];
export const keepOptions = [{ value: '5', label: 'Last 5 backups' }, { value: '10', label: 'Last 10 backups' },
  { value: '30', label: 'Last 30 backups' }, { value: '90', label: 'Last 90 backups' }, { value: '0', label: 'Keep all backups' }];

type BackupSettings = {
  folder: string | null;
  formats: { xlsx: boolean; csv: boolean; txt: boolean };
  schedule: Schedule;
  keep: number;
  lastRunAt: string | null;
  lastError: string | null;
  running: boolean;
  progress: string | null;
  set: (patch: Partial<Omit<BackupSettings, 'set'>>) => void;
};

export const useBackup = create<BackupSettings>()(persist((set) => ({
  folder: null,
  formats: { xlsx: true, csv: true, txt: true },
  schedule: 'daily',
  keep: 30,
  lastRunAt: null,
  lastError: null,
  running: false,
  progress: null,
  set: (patch) => set(patch),
}), {
  name: 'ascelstack.backup',
  partialize: ({ folder, formats, schedule, keep, lastRunAt, lastError }) => ({ folder, formats, schedule, keep, lastRunAt, lastError }),
}));

/** Every area the API can export, in the order sheets appear in the workbook. */
const areas: { resource: Resource; title: string }[] = [
  { resource: 'customers', title: 'Customers' }, { resource: 'leads', title: 'Leads' },
  { resource: 'quotations', title: 'Quotations' }, { resource: 'agreements', title: 'Agreements' },
  { resource: 'invoices', title: 'Invoices' }, { resource: 'payments', title: 'Payments' },
  { resource: 'expenses', title: 'Expenses' }, { resource: 'projects', title: 'Projects' },
  { resource: 'tasks', title: 'Tasks' }, { resource: 'services', title: 'Services' },
  { resource: 'approvals', title: 'Approvals' }, { resource: 'announcements', title: 'Announcements' },
  { resource: 'campaigns', title: 'Campaigns' }, { resource: 'site_pages', title: 'Website pages' },
  { resource: 'site_posts', title: 'Website posts' }, { resource: 'settings', title: 'Settings' },
];

/** API columns that hold money in paise; they are written in rupees. */
const moneyColumns = new Set(['amount', 'budget', 'cgst', 'cost', 'discount_amount', 'discountAmount', 'igst', 'min_price', 'minPrice',
  'price', 'sgst', 'spend', 'subtotal', 'total', 'value', 'paid', 'tax', 'balance', 'outstanding', 'due_amount']);
/** Internal search/visibility helpers that mean nothing outside the database. */
const hiddenColumns = new Set(['visible_to', 'visibleTo', 'search_text', 'searchText']);

type Row = Record<string, unknown>;
type Dataset = { name: string; title: string; columns: string[]; money: string[]; rows: unknown[][]; note: string | null };

function toDataset(name: string, title: string, records: Row[], note: string | null): Dataset {
  const columns: string[] = [];
  for (const record of records) for (const key of Object.keys(record)) if (!hiddenColumns.has(key) && !columns.includes(key)) columns.push(key);
  const lead = ['id', 'number', 'name', 'company', 'title'].filter((k) => columns.includes(k));
  const ordered = [...lead, ...columns.filter((c) => !lead.includes(c))];
  const money = ordered.filter((c) => moneyColumns.has(c) && records.some((r) => typeof r[c] === 'number'));
  const rows = records.map((r) => ordered.map((c) => {
    const v = r[c];
    if (v === undefined) return null;
    if (money.includes(c) && typeof v === 'number') return Math.round(v) / 100;
    return v;
  }));
  return { name, title, columns: ordered, money, rows, note };
}

const denied = (failure: unknown) => typeof failure === 'string' && ['permission_denied', 'not_found'].includes(failure);

async function collect(onProgress: (text: string) => void): Promise<Dataset[]> {
  const datasets: Dataset[] = [];
  for (const area of areas) {
    onProgress(`Reading ${area.title.toLowerCase()}…`);
    const records: Row[] = [];
    let cursor: string | null = null;
    let note: string | null = null;
    try {
      for (let page = 0; page < 400; page++) {
        const result: { records: Row[]; nextCursor: string | null } = await workspace.list<Row>(area.resource, { cursor });
        records.push(...result.records);
        cursor = result.nextCursor;
        if (!cursor) break;
      }
    } catch (failure) {
      if (!denied(failure)) throw failure;
      note = 'Not included: your role cannot view this area.';
    }
    datasets.push(toDataset(area.resource, area.title, records, note));
  }
  onProgress('Reading team members…');
  try {
    const members = await workspace.members();
    datasets.push(toDataset('members', 'Team members', members as unknown as Row[], null));
  } catch (failure) {
    if (!denied(failure)) throw failure;
    datasets.push(toDataset('members', 'Team members', [], 'Not included: only founders can view the team list.'));
  }
  return datasets;
}

export const backupApi = {
  pick: () => invoke<string | null>('backup_pick_folder'),
  status: (folder: string) => invoke<FolderStatus>('backup_folder_status', { folder }),
  list: (folder: string) => invoke<BackupEntry[]>('backup_list', { folder }),
  open: (folder: string, name?: string) => invoke<void>('backup_open', { folder, name: name ?? null }),
};

let inFlight: Promise<BackupEntry | null> | null = null;

/** Runs one backup into the connected folder. Returns the new backup, or null if it could not run. */
export function runBackup(reason: 'manual' | 'scheduled'): Promise<BackupEntry | null> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const store = useBackup.getState();
    const session = useSession.getState().session;
    if (!store.folder || session?.source !== 'live') return null;
    store.set({ running: true, progress: 'Checking the folder…', lastError: null });
    try {
      const status = await backupApi.status(store.folder);
      if (!status.exists) throw new Error('The backup folder is not available. Plug in the drive or reconnect the folder.');
      if (!status.writable) throw new Error('AscelStack One cannot write to the backup folder. Check its permissions or choose another folder.');
      const datasets = await collect((progress) => useBackup.getState().set({ progress }));
      useBackup.getState().set({ progress: 'Writing files…' });
      const { member } = session;
      const entry = await invoke<BackupEntry>('backup_write', {
        folder: store.folder,
        snapshot: { workspace: 'AscelStack Technologies', member: member.name, role: member.role, formats: store.formats, datasets },
      });
      const keep = useBackup.getState().keep;
      if (keep > 0) await invoke<number>('backup_prune', { folder: store.folder, keep });
      useBackup.getState().set({ lastRunAt: entry.created_at, lastError: null });
      toast(reason === 'manual' ? `Backup saved — ${entry.records} records` : `Scheduled backup saved — ${entry.records} records`);
      return entry;
    } catch (failure) {
      const message = failure instanceof Error ? failure.message
        : typeof failure === 'string' && failure.includes(' ') ? failure : errorMessage(failure);
      useBackup.getState().set({ lastError: message });
      toast(`Backup failed: ${message}`, 'err');
      return null;
    } finally {
      useBackup.getState().set({ running: false, progress: null });
      inFlight = null;
    }
  })();
  return inFlight;
}

export function backupDue(now = Date.now()) {
  const { folder, schedule, lastRunAt } = useBackup.getState();
  if (!folder || schedule === 'off') return false;
  const last = lastRunAt ? Date.parse(lastRunAt) : 0;
  return !last || now - last >= scheduleMs[schedule];
}

/** Mounted once in the shell: runs scheduled backups while the app is open and signed in. */
export function useScheduledBackups() {
  const live = useIsLive();
  useEffect(() => {
    if (!live) return;
    const tick = () => { if (backupDue() && !useBackup.getState().running) void runBackup('scheduled'); };
    const first = setTimeout(tick, 20_000);
    const timer = setInterval(tick, 5 * 60_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [live]);
}

export function nextBackupAt(): Date | null {
  const { folder, schedule, lastRunAt } = useBackup.getState();
  if (!folder || schedule === 'off') return null;
  const last = lastRunAt ? Date.parse(lastRunAt) : Date.now();
  return new Date(last + scheduleMs[schedule]);
}
