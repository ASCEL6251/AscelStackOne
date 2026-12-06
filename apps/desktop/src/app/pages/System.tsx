import { useEffect, useState, type ReactNode } from 'react';
import { previewEnabled } from '../flags';
import {
  Bell, Building, Check, Cloud, CloudOff, Database, Eye, EyeOff, FolderOpen, HardDrive, Info, Keyboard, KeyRound, LayoutPanelLeft, Monitor, Moon, Palette,
  Pin, PinOff, Play, RefreshCw, RotateCcw, Server, Shield, ShieldCheck, SlidersHorizontal, Sun, User, UserRound, Wifi,
} from 'lucide-react';
import { errorMessage, liveApi, type Device as LiveDevice } from '../../liveApi';
import { auditLog, backupHistory, backupTargets, devices as seedDevices, loginHistory, syncConflicts, syncQueue } from '../data';
import { byKey, canAccess, groups, modules } from '../modules';
import { useIsLive, useMember, useSession } from '../session';
import { defaultSettings, isFounder, useNav, useSettings, type Accent } from '../store';
import { DevRoleSwitcher } from '../Shell';
import { backupApi, keepOptions, nextBackupAt, runBackup, scheduleOptions, useBackup, type BackupEntry, type FolderStatus, type Schedule } from '../backup';
import { useRecords, workspace, type AuditEntry, type Permission, type Scope } from '../workspace';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Kbd, Kpi, Modal, PageHeader, Progress, Props, Segmented, Select, Tabs, Toggle, cx, mod, toast } from '../ui';

/* ───────────────────────── Sync center ───────────────────────── */
function PreviewSyncCenter() {
  const online = useNav((s) => s.online);
  const [queue, setQueue] = useState(syncQueue);
  const [conflicts, setConflicts] = useState(syncConflicts);
  const [syncing, setSyncing] = useState(false);
  const interval = useSettings((s) => s.syncMinutes);
  function syncNow() { setSyncing(true); setTimeout(() => { setSyncing(false); setQueue((q) => q.filter((x) => x.state !== 'Pending')); toast('Pushed 2 operations · pulled 14 changes'); }, 1200); }
  return <div className="page">
    <PageHeader eyebrow="SYSTEM" title="Synchronization center" subtitle={`Local-first · encrypted SQLite → durable outbox → API gateway → Supabase · every ${interval} min and on reconnect`}
      actions={<Button variant="primary" icon={RefreshCw} onClick={syncNow} disabled={syncing || !online}>{syncing ? 'Syncing…' : 'Sync now'}</Button>} />
    <div className="kpis">
      <Kpi icon={online ? Wifi : CloudOff} label="Connection" value={online ? 'Online' : 'Offline'} hint={online ? 'Realtime connected' : 'Working from local data'} />
      <Kpi icon={Check} label="Last successful sync" value="2 min ago" hint="cursor 0x8f21c4" />
      <Kpi label="Pending operations" value={queue.filter((q) => q.state === 'Pending').length} />
      <Kpi label="Failed" value={queue.filter((q) => q.state === 'Failed').length} />
      <Kpi label="Conflicts" value={conflicts.length} />
    </div>
    <div className="grid g-2">
      <Card title="Outbox" subtitle="Never discarded silently — each operation has an idempotency key" flush>
        {queue.length ? <ul className="list">{queue.map((o) => <li key={o.id} className="list-row">
          <span className="list-main"><b>{o.label}</b><small>{o.entity} · {o.id} · queued {o.at}{o.attempts ? ` · ${o.attempts} attempts` : ''}</small>{o.error && <small className="text-red">{o.error}</small>}{o.progress !== undefined && <Progress value={o.progress} />}</span>
          <Badge>{o.state}</Badge>{o.state === 'Failed' && <Button size="sm" onClick={() => { setQueue(queue.map((x) => x.id === o.id ? { ...x, state: 'Pending', error: undefined } : x)); toast('Retry scheduled'); }}>Retry</Button>}
        </li>)}</ul> : <EmptyState icon={Check} title="Outbox empty" body="Everything is synced." />}
      </Card>
      <Card title="Transfer progress">
        <div className="meters">
          <div><div className="row between"><span>Uploading attachments</span><span className="muted">1.3 / 2.1 MB</span></div><Progress value={64} /></div>
          <div><div className="row between"><span>Downloading changes</span><span className="muted">14 / 14 records</span></div><Progress value={100} /></div>
          <div><div className="row between"><span>Local database</span><span className="muted">48 MB · SQLCipher · WAL</span></div><Progress value={22} /></div>
        </div>
        <p className="hint mt-12"><Info size={12} /> Realtime events are hints only — incremental pulls with server cursors always run.</p>
      </Card>
    </div>
    <Card title="Conflicts" subtitle="Financial records and signed agreements never use last-write-wins" flush>
      {conflicts.length ? <DataTable rows={conflicts} columns={[
        { key: 'r', header: 'Record', render: (c) => <span className="cell-main"><b>{c.record}</b><small>{c.entity} · {c.field}</small></span> },
        { key: 'l', header: 'This device', render: (c) => <code>{c.local}</code> },
        { key: 's', header: 'Server', render: (c) => <span className="cell-main"><code>{c.server}</code><small>by {c.serverBy}</small></span> },
        { key: 'p', header: 'Policy', render: (c) => <span className="muted">{c.policy}</span> },
        { key: 'a', header: '', align: 'right', render: (c) => <span className="row gap-4"><Button size="sm" onClick={() => { setConflicts(conflicts.filter((x) => x.id !== c.id)); toast('Kept this device’s value — new version pushed'); }}>Keep mine</Button><Button size="sm" variant="primary" onClick={() => { setConflicts(conflicts.filter((x) => x.id !== c.id)); toast('Accepted server value'); }}>Use server</Button></span> },
      ]} /> : <EmptyState icon={Check} title="No conflicts" />}
    </Card>
  </div>;
}

/* ───────────────────────── Backup & storage ───────────────────────── */
function PreviewBackup() {
  const [connect, setConnect] = useState(false);
  const [restore, setRestore] = useState(false);
  const [step, setStep] = useState(1);
  return <div className="page">
    <PageHeader eyebrow="SYSTEM" title="Backup & connected storage" subtitle="3-2-1: three copies · two media · one off-site · AES-256-GCM · SHA-256 verified"
      actions={<><Button icon={RotateCcw} onClick={() => { setStep(1); setRestore(true); }}>Restore…</Button><Button icon={HardDrive} onClick={() => setConnect(true)}>Connect storage</Button><Button variant="primary" icon={Play} onClick={() => toast('Manual backup started — consistent SQLite snapshot via backup API')}>Back up now</Button></>} />
    <div className="kpis compact"><Kpi label="Last verified backup" value="Today 02:00" /><Kpi label="Copies" value="3 of 4 healthy" /><Kpi label="Retention" value="30–90 days" /><Kpi label="Last restore test" value="18 Nov · passed" /></div>
    <div className="grid g-2">{backupTargets.map((b) => <Card key={b.id} title={b.name} subtitle={b.kind + ' · ' + b.schedule} actions={<Badge>{b.status}</Badge>}>
      <div className="row between"><span className="muted">Last backup</span><span>{b.last}</span></div>
      <div className="row between"><span className="muted">Size</span><span>{b.size}</span></div>
      <div className="mt-8"><div className="row between"><small className="muted">Capacity used</small><small className="muted">{b.used}%</small></div><Progress value={b.used} tone={b.used > 70 ? 'amber' : 'accent'} /></div>
      {b.status === 'Warning' && <p className="callout amber mt-8">Last 2 scheduled runs failed: OAuth token expired. Reconnect Google Drive.</p>}
      {b.status === 'Disconnected' && <p className="callout mt-8">Drive not connected. Plug in the SSD to run the scheduled copy.</p>}
    </Card>)}</div>
    <Card title="Backup history" flush><DataTable rows={backupHistory} columns={[
      { key: 't', header: 'Destination', render: (b) => <b>{b.target}</b> }, { key: 'ty', header: 'Type', render: (b) => b.type }, { key: 's', header: 'Started', render: (b) => b.started },
      { key: 'd', header: 'Duration', render: (b) => b.duration }, { key: 'sz', header: 'Size', render: (b) => b.size, align: 'right' }, { key: 'h', header: 'SHA-256', render: (b) => <code className="muted">{b.hash}</code> }, { key: 'r', header: 'Result', render: (b) => <Badge>{b.result}</Badge> },
    ]} /></Card>
    <Card title="Recovery key"><p className="muted">The backup encryption key is wrapped with a recovery key held offline by two founders. AscelStack cannot recover backups without it.</p><div className="row gap-8 mt-8"><Button icon={KeyRound} onClick={() => toast('Re-authenticate to view recovery key')}>View recovery key</Button><Button onClick={() => toast('Rotation requires approval from 2 founders')}>Rotate key</Button></div></Card>
    <Modal open={connect} onClose={() => setConnect(false)} title="Connect backup destination" footer={<Button onClick={() => setConnect(false)}>Close</Button>}>
      <div className="provider-grid">{[['Google Drive', Cloud], ['Cloudflare R2', Server], ['S3-compatible', Database], ['External SSD / HDD', HardDrive], ['Local folder', FolderOpen], ['Network storage (NAS)', Server]].map(([n, I]) => { const Icon = I as typeof Cloud; return <button key={String(n)} className="provider" onClick={() => { setConnect(false); toast(String(n) + ' — setup opened'); }}><Icon size={18} /><b>{String(n)}</b></button>; })}</div>
      <p className="hint mt-12"><Info size={12} /> The live database is never placed inside a sync folder — snapshots are exported, encrypted, then uploaded.</p>
    </Modal>
    <Modal open={restore} onClose={() => setRestore(false)} title={`Restore wizard · step ${step} of 3`} footer={<><Button onClick={() => step > 1 ? setStep(step - 1) : setRestore(false)}>{step > 1 ? 'Back' : 'Cancel'}</Button><Button variant="primary" onClick={() => step < 3 ? setStep(step + 1) : (setRestore(false), toast('Restore request sent — requires approval from 2 founders'))}>{step < 3 ? 'Continue' : 'Request restore'}</Button></>}>
      {step === 1 && <><p>Choose a snapshot.</p><ul className="list">{backupHistory.filter((b) => b.result === 'Verified').map((b) => <li key={b.id} className="list-row"><input type="radio" name="snap" defaultChecked={b.id === 'bk-221'} /><span className="list-main"><b>{b.started}</b><small>{b.target} · {b.type} · {b.size}</small></span></li>)}</ul></>}
      {step === 2 && <><p>Verify integrity before restoring.</p><Props items={[['Checksum', <Badge key="c">Verified</Badge>], ['Decryption test', <Badge key="d">Verified</Badge>], ['Schema version', '2026.12.1 (compatible)']]} /></>}
      {step === 3 && <p className="callout amber">Restoring replaces data in a staging copy first. Production is swapped only after two founders approve. Current data is snapshotted beforehand.</p>}
    </Modal>
  </div>;
}

/* ───────────────────────── Security & devices ───────────────────────── */
export function Security() {
  const me = useMember();
  const live = useIsLive();
  const founder = isFounder(me.role);
  const [tab, setTab] = useState<'Devices' | 'Login history' | 'Audit log' | 'Policies'>('Devices');
  return <div className="page">
    <PageHeader eyebrow="SYSTEM" title="Security & devices" subtitle={founder ? 'Device enrollment, sessions, audit trail and access policies' : 'Your enrolled devices and sign-in activity'} />
    {!live && <div className="kpis compact"><Kpi icon={ShieldCheck} label="Enrolled devices" value={seedDevices.filter((d) => d.status === 'approved').length} /><Kpi label="Pending approval" value={seedDevices.filter((d) => d.status === 'pending').length} /><Kpi label="Blocked sign-ins (7d)" value="3" /><Kpi label="MFA" value="Enforced" /></div>}
    <Tabs tabs={(founder ? ['Devices', 'Login history', 'Audit log', 'Policies'] : ['Devices', 'Login history']) as ('Devices' | 'Login history' | 'Audit log' | 'Policies')[]} value={tab} onChange={setTab} />
    {tab === 'Devices' && (live ? <LiveDevices /> : <Card flush><DataTable rows={founder ? seedDevices : seedDevices.filter((d) => d.member === me.name)} columns={[
      { key: 'l', header: 'Device', render: (d) => <span className="row gap-8"><Monitor size={14} className="muted" /><span className="cell-main"><b>{d.label}</b><small>{d.platform}</small></span></span> },
      { key: 'm', header: 'Member', render: (d) => d.member }, { key: 's', header: 'Status', render: (d) => <Badge>{d.status}</Badge> },
      { key: 'ls', header: 'Last seen', render: (d) => d.lastSeen }, { key: 'le', header: 'Offline lease', render: (d) => d.lease },
      ...(founder ? [{ key: 'a', header: '', align: 'right' as const, render: (d: (typeof seedDevices)[number]) => <span className="row gap-4">{d.status === 'pending' && <Button size="sm" variant="primary" onClick={() => toast('Device approved')}>Approve</Button>}{d.status !== 'revoked' && <Button size="sm" variant="danger" onClick={() => toast('Revoked — takes effect on reconnect or lease expiry')}>Revoke</Button>}</span> }] : []),
    ]} /></Card>)}
    {tab === 'Login history' && live && <Card><EmptyState title="Sign-in history is kept by Clerk" body="Review sign-ins in the Clerk dashboard. Device approvals and every workspace change are in the audit log." /></Card>}
    {tab === 'Login history' && !live && <Card flush><DataTable rows={loginHistory.filter((l) => founder || l.who === me.name).map((l, i) => ({ id: String(i), ...l }))} columns={[
      { key: 'w', header: 'When', render: (l) => l.when }, { key: 'u', header: 'Account', render: (l) => l.who }, { key: 'e', header: 'Event', render: (l) => l.event }, { key: 'd', header: 'Device', render: (l) => l.device }, { key: 'r', header: 'Result', render: (l) => <Badge tone={l.result.startsWith('Blocked') ? 'red' : l.result.startsWith('Pending') ? 'amber' : 'green'}>{l.result}</Badge> },
    ]} /></Card>}
    {tab === 'Audit log' && live && <LiveAudit />}
    {tab === 'Audit log' && !live && <Card title="Append-only audit log" subtitle="Hash-chained · cannot be edited or disabled from the app" flush><DataTable dense rows={auditLog.map((a, i) => ({ id: String(i), ...a }))} columns={[
      { key: 'w', header: 'Time', render: (a) => a.when }, { key: 'a', header: 'Actor', render: (a) => a.actor }, { key: 'ac', header: 'Action', render: (a) => <code>{a.action}</code> }, { key: 's', header: 'Subject', render: (a) => a.subject },
    ]} /></Card>}
    {tab === 'Policies' && <div className="grid g-2">
      <Card title="Offline authorization"><Props items={[['Staff offline lease', '24 hours'], ['Founder offline lease', '72 hours'], ['Inactivity lock', '10 minutes'], ['Max online session', '8 hours']]} /><p className="hint mt-8"><Info size={12} /> A fully disconnected device keeps access until its lease expires or it reconnects.</p></Card>
      <Card title="Access rules"><Props items={[['Public registration', 'Disabled'], ['Sign-in method', 'Google via Clerk'], ['New device', 'Founder approval required'], ['Staff access', 'Enrolled desktop devices only'], ['MFA', 'Required for founders']]} /></Card>
    </div>}
  </div>;
}

function LiveDevices() {
  const [list, setList] = useState<LiveDevice[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = () => { setLoading(true); liveApi.devices().then((r) => setList(r.devices)).catch((e) => { if (e === 'sign_in_required') useSession.getState().end(); else setError(errorMessage(e)); }).finally(() => setLoading(false)); };
  useEffect(load, []);
  async function set(d: LiveDevice, status: 'approved' | 'revoked') { try { await liveApi.updateDevice(d.id, status); setList((l) => l.map((x) => x.id === d.id ? { ...x, status } : x)); toast('Device ' + status); } catch (e) { setError(errorMessage(e)); } }
  if (error) return <ErrorState title="Couldn’t load devices" body={error} action={<Button onClick={() => { setError(''); load(); }}>Retry</Button>} />;
  return <Card flush>{loading ? <p className="pad muted">Loading devices…</p> : <DataTable rows={list} columns={[
    { key: 'l', header: 'Device', render: (d) => <b>{d.label}</b> }, { key: 'm', header: 'Member', render: (d) => d.member }, { key: 'p', header: 'Platform', render: (d) => d.platform === 'macos' ? 'macOS' : 'Windows' },
    { key: 's', header: 'Status', render: (d) => <Badge>{d.status}</Badge> },
    { key: 'a', header: '', align: 'right', render: (d) => <span className="row gap-4">{d.status === 'pending' && <Button size="sm" variant="primary" onClick={() => void set(d, 'approved')}>Approve</Button>}{d.status !== 'revoked' && <Button size="sm" variant="danger" onClick={() => void set(d, 'revoked')}>Revoke</Button>}</span> },
  ]} />}</Card>;
}

function LiveAudit() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  async function load(from: string | null) {
    setState('loading');
    try {
      const page = await workspace.audit(from);
      setEntries((e) => (from ? [...e, ...page.entries] : page.entries));
      setCursor(page.nextCursor);
      setState('ready');
    } catch (e) { setError(errorMessage(e)); setState('error'); }
  }
  useEffect(() => { void load(null); }, []);
  if (state === 'error') return <ErrorState title="Couldn’t load the audit log" body={error} action={<Button onClick={() => void load(null)}>Retry</Button>} />;
  return <Card title="Audit log" subtitle="Written by the database on every change · read-only from the app" flush actions={<Button size="sm" onClick={() => void load(null)}>Refresh</Button>}>
    <DataTable dense rows={entries} empty={<EmptyState title={state === 'loading' ? 'Loading…' : 'No entries yet'} />} columns={[
      { key: 'w', header: 'Time', render: (a) => a.when.slice(0, 19).replace('T', ' ') }, { key: 'a', header: 'Actor', render: (a) => a.actor },
      { key: 'ac', header: 'Action', render: (a) => <code>{a.action}</code> }, { key: 'r', header: 'Area', render: (a) => a.resource ?? '—' },
      { key: 's', header: 'Subject', render: (a) => <span className="muted">{a.subject}</span> },
    ]} />
    {cursor && <div className="pad"><Button size="sm" disabled={state === 'loading'} onClick={() => void load(cursor)}>Load older entries</Button></div>}
  </Card>;
}

/* ───────────────────────── Live: sync & backup status ───────────────────────── */
export function SyncCenter() {
  const live = useIsLive();
  const online = useNav((s) => s.online);
  if (!live) return <PreviewSyncCenter />;
  return <div className="page">
    <PageHeader eyebrow="SYSTEM" title="Synchronization center" subtitle="Connected workspace" />
    <div className="kpis compact"><Kpi icon={online ? Wifi : CloudOff} label="Connection" value={online ? 'Online' : 'Offline'} /><Kpi label="Mode" value="Direct" hint="every change is saved to the server immediately" /></div>
    <Card><EmptyState icon={Check} title="Nothing queued" body="This release saves every change straight to AscelStack One, so there is no outbox or conflict queue. Edits made at the same time by two people are caught by version checks and the newer copy is reloaded. The encrypted offline cache is on the roadmap." /></Card>
  </div>;
}

export function Backup() {
  const live = useIsLive();
  if (!live) return <PreviewBackup />;
  return <LiveBackup />;
}

const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const fmtWhen = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never';

function LiveBackup() {
  const b = useBackup();
  const [status, setStatus] = useState<FolderStatus | null>(null);
  const [history, setHistory] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async (folder = b.folder) => {
    if (!folder) { setStatus(null); setHistory([]); return; }
    setLoading(true);
    try {
      const st = await backupApi.status(folder);
      setStatus(st);
      setHistory(st.exists ? await backupApi.list(folder) : []);
    } catch (e) { toast(typeof e === 'string' ? e : 'Could not read the backup folder', 'err'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [b.folder, b.lastRunAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    try {
      const folder = await backupApi.pick();
      if (!folder) return;
      b.set({ folder, lastError: null });
      toast('Backup folder connected');
    } catch (e) { toast(typeof e === 'string' ? e : 'Could not connect that folder', 'err'); }
  };
  const disconnect = () => { b.set({ folder: null, lastRunAt: null, lastError: null }); toast('Backup folder disconnected. Existing backups were left in place.'); };
  const open = (name?: string) => b.folder && backupApi.open(b.folder, name).catch((e) => toast(typeof e === 'string' ? e : 'Could not open the folder', 'err'));
  const setFormat = (key: 'xlsx' | 'csv' | 'txt', on: boolean) => {
    const next = { ...b.formats, [key]: on };
    if (!next.xlsx && !next.csv && !next.txt) { toast('Keep at least one format switched on', 'warn'); return; }
    b.set({ formats: next });
  };
  const next = nextBackupAt();
  const health = !b.folder ? null : !status ? 'Checking' : !status.exists ? 'Folder missing' : !status.writable ? 'Read-only' : b.lastError ? 'Last run failed' : 'Healthy';

  return <div className="page">
    <PageHeader eyebrow="SYSTEM" title="Backup & storage" subtitle="Save a copy of the workspace to a folder on this computer, an external drive or a synced folder — as Excel, CSV and text."
      actions={b.folder ? <><Button icon={FolderOpen} onClick={() => open()}>Open folder</Button><Button variant="primary" icon={b.running ? RefreshCw : Play} disabled={b.running || status?.exists === false} onClick={() => void runBackup('manual')}>{b.running ? 'Backing up…' : 'Back up now'}</Button></>
        : <Button variant="primary" icon={FolderOpen} onClick={connect}>Connect folder</Button>} />

    {!b.folder ? <Card><EmptyState icon={HardDrive} title="Connect a backup folder" body="Choose any folder — on this Mac or PC, an external SSD, or a Google Drive / iCloud / OneDrive synced folder. AscelStack One creates an “AscelStack One Backups” folder inside it and saves every area you can access as an Excel workbook, CSV files and readable text files."
      action={<Button variant="primary" icon={FolderOpen} onClick={connect}>Connect folder</Button>} /></Card> : <>
      <div className="kpis compact">
        <Kpi label="Status" value={health ?? '—'} />
        <Kpi label="Last backup" value={fmtWhen(b.lastRunAt)} />
        <Kpi label="Next automatic backup" value={next ? fmtWhen(next.toISOString()) : 'Manual only'} />
        <Kpi label="Backups in folder" value={String(history.length)} />
      </div>
      {b.running && <p className="callout mt-8"><RefreshCw size={12} /> {b.progress ?? 'Working…'}</p>}
      {b.lastError && !b.running && <p className="callout amber mt-8">Last backup failed: {b.lastError}</p>}
      {status && !status.exists && <p className="callout amber mt-8">The folder can’t be found. Plug in the drive it’s on, or choose another folder.</p>}

      <div className="grid g-2">
        <Card title="Backup folder" actions={<Badge>{health ?? ''}</Badge>}>
          <Props items={[['Location', <code key="f" className="muted" style={{ wordBreak: 'break-all' }}>{b.folder}/AscelStack One Backups</code>], ['Saved on', 'This device only']]} />
          <div className="row gap-8 mt-8"><Button icon={FolderOpen} onClick={connect}>Change folder</Button><Button icon={RefreshCw} onClick={() => void refresh()} disabled={loading}>Refresh</Button><Button icon={CloudOff} onClick={disconnect}>Disconnect</Button></div>
        </Card>
        <Card title="What each backup contains">
          <Toggle checked={b.formats.xlsx} onChange={(v) => setFormat('xlsx', v)} label="Excel workbook — one sheet per area, with a summary sheet" />
          <Toggle checked={b.formats.csv} onChange={(v) => setFormat('csv', v)} label="CSV files — one per area, for any spreadsheet or database" />
          <Toggle checked={b.formats.txt} onChange={(v) => setFormat('txt', v)} label="Text files — readable record-by-record copies" />
          <p className="hint mt-8"><Info size={12} /> A manifest.json and README.txt describe every backup. Amounts are in rupees.</p>
        </Card>
        <Card title="Schedule">
          <Field label="Automatic backups"><Select value={b.schedule} onChange={(v) => b.set({ schedule: v as Schedule })} options={scheduleOptions} /></Field>
          <Field label="Keep"><Select value={String(b.keep)} onChange={(v) => b.set({ keep: Number(v) })} options={keepOptions} /></Field>
          <p className="hint mt-8"><Info size={12} /> Automatic backups run while AscelStack One is open and signed in. Older backups beyond the limit are removed; nothing else in the folder is touched.</p>
        </Card>
        <Card title="Server backups"><p className="muted">The live workspace is stored in the company database, which keeps its own daily backups with point-in-time recovery. Folder backups are an extra copy you control, containing what your role can see.</p></Card>
      </div>

      <Card title="Backups in this folder" flush>{history.length === 0 ? <EmptyState icon={Database} title="No backups yet" body="Click Back up now to create the first one." /> :
        <DataTable rows={history.map((h) => ({ ...h, id: h.name }))} columns={[
          { key: 'n', header: 'Backup', render: (h) => <b>{fmtWhen(h.created_at)}</b> },
          { key: 'm', header: 'By', render: (h) => h.member },
          { key: 'r', header: 'Records', render: (h) => h.records.toLocaleString('en-IN'), align: 'right' },
          { key: 'd', header: 'Areas', render: (h) => h.datasets, align: 'right' },
          { key: 's', header: 'Size', render: (h) => fmtBytes(h.bytes), align: 'right' },
          { key: 'o', header: '', render: (h) => <Button size="sm" icon={FolderOpen} onClick={() => open(h.name)}>Open</Button>, align: 'right' },
        ]} />}</Card>
    </>}
  </div>;
}

/* ───────────────────────── Settings (all customization lives here) ───────────────────────── */
type Section = 'appearance' | 'sidebar' | 'company' | 'access' | 'workspace' | 'notifications' | 'shortcuts' | 'sync' | 'security' | 'startup' | 'account' | 'developer' | 'about';
const sections: { key: Section; label: string; icon: typeof Palette; dev?: boolean; founders?: boolean }[] = [
  { key: 'appearance', label: 'Appearance', icon: Palette }, { key: 'sidebar', label: 'Sidebar & navigation', icon: LayoutPanelLeft },
  { key: 'company', label: 'Company', icon: Building, founders: true }, { key: 'access', label: 'Roles & permissions', icon: Shield, founders: true },
  { key: 'workspace', label: 'Workspace & formats', icon: SlidersHorizontal }, { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard }, { key: 'sync', label: 'Sync & offline', icon: RefreshCw },
  { key: 'security', label: 'Privacy & security', icon: Shield }, { key: 'startup', label: 'Startup & window', icon: Monitor },
  { key: 'account', label: 'Account', icon: User }, { key: 'developer', label: 'Developer', icon: Server, dev: true }, { key: 'about', label: 'About', icon: Info },
];

const accents: { key: Accent; label: string }[] = [{ key: 'steel', label: 'AscelStack steel' }, { key: 'ink', label: 'Ink' }, { key: 'teal', label: 'Teal' }, { key: 'violet', label: 'Violet' }, { key: 'amber', label: 'Amber' }, { key: 'rose', label: 'Rose' }];

function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return <div className="setting-row"><div><b>{title}</b>{desc && <small>{desc}</small>}</div><div className="setting-ctl">{children}</div></div>;
}

export function SettingsPage({ param }: { param?: string }) {
  const s = useSettings();
  const me = useMember();
  const [sec, setSec] = useState<Section>((sections.find((x) => x.key === param)?.key) ?? 'appearance');
  const visible = sections.filter((x) => (!x.dev || previewEnabled) && (!x.founders || isFounder(me.role)));
  const allowed = modules.filter((m) => canAccess(m, me.role) && !m.hidden);
  return <div className="page settings-page">
    <PageHeader eyebrow="SYSTEM" title="Settings" subtitle="Every preference is stored on this device and applies instantly" actions={<Button icon={RotateCcw} onClick={() => { s.reset(); toast('Settings restored to defaults'); }}>Reset to defaults</Button>} />
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings sections">{visible.map((x) => <button key={x.key} className={cx(sec === x.key && 'active')} onClick={() => setSec(x.key)}><x.icon size={14} />{x.label}</button>)}</nav>
      <div className="settings-body">
        {sec === 'appearance' && <>
          <h2>Appearance</h2>
          <Row title="Theme" desc="Follow system switches automatically with macOS or Windows.">
            <div className="theme-cards">{([['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]] as const).map(([k, l, I]) => <button key={k} className={cx('theme-card', 't-' + k, s.theme === k && 'on')} onClick={() => s.set({ theme: k })} aria-pressed={s.theme === k}><span className="tc-preview"><i /><i /><i /></span><span><I size={12} />{l}</span></button>)}</div>
          </Row>
          <Row title="Accent colour" desc="Used for primary actions, focus and charts."><div className="swatches">{accents.map((a) => <button key={a.key} className={cx('swatch', 'a-' + a.key, s.accent === a.key && 'on')} onClick={() => s.set({ accent: a.key })} aria-label={a.label} title={a.label}>{s.accent === a.key && <Check size={12} />}</button>)}</div></Row>
          <Row title="Density" desc="Compact fits more rows in tables and lists."><Segmented options={[{ key: 'compact', label: 'Compact' }, { key: 'comfortable', label: 'Comfortable' }]} value={s.density} onChange={(v) => s.set({ density: v })} /></Row>
          <Row title="Text size"><Segmented options={[{ key: '12', label: 'S' }, { key: '13', label: 'M' }, { key: '14', label: 'L' }, { key: '15', label: 'XL' }]} value={String(s.fontSize) as '12'} onChange={(v) => s.set({ fontSize: Number(v) as 13 })} /></Row>
          <Row title="Corner radius"><Segmented options={[{ key: 'sharp', label: 'Sharp' }, { key: 'default', label: 'Default' }, { key: 'round', label: 'Round' }]} value={s.radius} onChange={(v) => s.set({ radius: v })} /></Row>
          <Row title="Striped table rows"><Toggle label="Striped rows" checked={s.tableStripes} onChange={(v) => s.set({ tableStripes: v })} /></Row>
          <Row title="Chart gridlines"><Toggle label="Chart gridlines" checked={s.chartGrid} onChange={(v) => s.set({ chartGrid: v })} /></Row>
          <Row title="Reduce motion" desc="Disables transitions and chart animation."><Toggle label="Reduce motion" checked={s.reduceMotion} onChange={(v) => s.set({ reduceMotion: v })} /></Row>
          <Row title="Window chrome" desc="Auto matches your OS. Preview the other platform’s title bar here."><Select value={s.chrome} onChange={(v) => s.set({ chrome: v as 'auto' })} options={[{ value: 'auto', label: 'Automatic' }, { value: 'macos', label: 'macOS style' }, { value: 'windows', label: 'Windows style' }]} /></Row>
        </>}
        {sec === 'sidebar' && <>
          <h2>Sidebar & navigation</h2>
          <Row title="Collapse sidebar" desc={`Icons only. Shortcut ${mod}B.`}><Toggle label="Collapse sidebar" checked={s.sidebarCollapsed} onChange={(v) => s.set({ sidebarCollapsed: v })} /></Row>
          <Row title="Sidebar width" desc="You can also drag the sidebar edge."><input type="range" min={200} max={360} step={4} value={s.sidebarWidth} onChange={(e) => s.set({ sidebarWidth: Number(e.target.value) })} aria-label="Sidebar width" /><span className="num muted w-40">{s.sidebarWidth}px</span></Row>
          <Row title="Show group headings"><Toggle label="Group headings" checked={s.sidebarGroups} onChange={(v) => s.set({ sidebarGroups: v })} /></Row>
          <Row title="Show counts"><Toggle label="Show counts" checked={s.sidebarCounts} onChange={(v) => s.set({ sidebarCounts: v })} /></Row>
          <h3>Modules</h3><p className="muted mb-12">Pin modules to the top ({mod}1–9 opens pinned items in order) or hide ones you don’t use. Access is still controlled by your role.</p>
          {groups.map((g) => { const items = allowed.filter((m) => m.group === g); if (!items.length) return null; return <div key={g} className="module-group"><h4>{g}</h4>{items.map((m) => {
            const hidden = s.hiddenModules.includes(m.key), pinned = s.pinned.includes(m.key);
            return <div key={m.key} className="module-row"><m.icon size={14} className="muted" /><span className={cx(hidden && 'faint')}>{m.group === 'Founder dashboards' ? m.label + ' dashboard' : m.label}</span>
              <Button size="sm" variant="ghost" icon={pinned ? PinOff : Pin} onClick={() => s.togglePin(m.key)} aria-label={pinned ? 'Unpin' : 'Pin'}>{pinned ? 'Unpin' : 'Pin'}</Button>
              <Button size="sm" variant="ghost" icon={hidden ? EyeOff : Eye} onClick={() => s.toggleHidden(m.key)} aria-label={hidden ? 'Show' : 'Hide'}>{hidden ? 'Hidden' : 'Shown'}</Button></div>;
          })}</div>; })}
        </>}
        {sec === 'company' && isFounder(me.role) && <CompanySettings />}
        {sec === 'access' && isFounder(me.role) && <AccessSettings canEdit={me.role === 'CEO'} />}
        {sec === 'workspace' && <>
          <h2>Workspace & formats</h2>
          <Row title="Open on launch"><Segmented options={[{ key: 'last', label: 'Last page' }, { key: 'fixed', label: 'Fixed page' }]} value={s.restoreLastPage ? 'last' : 'fixed'} onChange={(v) => s.set({ restoreLastPage: v === 'last' })} /></Row>
          <Row title="Default page"><Select value={s.landing} onChange={(v) => s.set({ landing: v })} options={allowed.map((m) => ({ value: m.key, label: m.label }))} /></Row>
          <Row title="Date format"><Select value={s.dateStyle} onChange={(v) => s.set({ dateStyle: v as 'dd-mmm-yyyy' })} options={[{ value: 'dd-mmm-yyyy', label: '05 Dec 2026' }, { value: 'dd/mm/yyyy', label: '05/12/2026' }, { value: 'yyyy-mm-dd', label: '2026-12-05' }]} /></Row>
          <Row title="Display currency" desc="Records are stored in INR; USD is display-only."><Segmented options={[{ key: 'INR', label: '₹ INR' }, { key: 'USD', label: '$ USD' }]} value={s.currency} onChange={(v) => s.set({ currency: v })} /></Row>
          <Row title="Week starts on"><Segmented options={[{ key: 'monday', label: 'Monday' }, { key: 'sunday', label: 'Sunday' }]} value={s.weekStart} onChange={(v) => s.set({ weekStart: v })} /></Row>
        </>}
        {sec === 'notifications' && <>
          <h2>Notifications</h2>
          <Row title="Desktop notifications" desc="Native macOS / Windows notifications."><Toggle label="Desktop notifications" checked={s.notifications.desktop} onChange={(v) => s.setNotify({ desktop: v })} /></Row>
          <Row title="Sound"><Toggle label="Sound" checked={s.notifications.sound} onChange={(v) => s.setNotify({ sound: v })} /></Row>
          <h3>Notify me about</h3>
          {([['approvals', 'Approval requests'], ['leads', 'Lead follow-up reminders'], ['payments', 'Payments & reminders'], ['tasks', 'Tasks & project deadlines'], ['announcements', 'Announcements'], ['backups', 'Backup failures'], ['sync', 'Sync failures & conflicts']] as const).map(([k, l]) => <Row key={k} title={l}><Toggle label={l} checked={s.notifications[k]} onChange={(v) => s.setNotify({ [k]: v })} /></Row>)}
        </>}
        {sec === 'shortcuts' && <>
          <h2>Keyboard shortcuts</h2>
          {[['Command palette', `${mod} K`], ['Settings', `${mod} ,`], ['Toggle sidebar', `${mod} B`], ['Back / forward', `${mod} [  /  ${mod} ]`], ['New quotation', `${mod} ⇧ N`], ['Open pinned module 1–9', `${mod} 1…9`], ['Lock workspace', `${mod} L`], ['Close panel / dialog', 'Esc'], ['Pin / unpin sidebar item', 'Right-click']].map(([a, k]) => <Row key={a} title={a}><Kbd>{k}</Kbd></Row>)}
        </>}
        {sec === 'sync' && <>
          <h2>Sync & offline</h2>
          <Row title="Sync interval" desc="Also syncs on reconnect and after every local change."><Select value={String(s.syncMinutes)} onChange={(v) => s.set({ syncMinutes: Number(v) })} options={[{ value: '1', label: 'Every minute' }, { value: '5', label: 'Every 5 minutes' }, { value: '15', label: 'Every 15 minutes' }, { value: '60', label: 'Hourly' }]} /></Row>
          <Row title="Sync on metered connections"><Toggle label="Metered sync" checked={s.syncOnMetered} onChange={(v) => s.set({ syncOnMetered: v })} /></Row>
          <Row title="Offline access" desc="Set by your role and company policy."><span className="muted">{me.role === 'Staff' ? '24 hours' : '72 hours'}</span></Row>
          <Row title="Local data" desc="Encrypted with SQLCipher. Key stored in the OS keychain."><Button size="sm" onClick={() => useNav.getState().go('sync')}>Open sync center</Button></Row>
        </>}
        {sec === 'security' && <>
          <h2>Privacy & security</h2>
          <Row title="Lock after inactivity" desc="Company maximum is 10 minutes."><Select value={String(s.lockMinutes)} onChange={(v) => s.set({ lockMinutes: Number(v) })} options={['1', '2', '5', '10'].map((m) => ({ value: m, label: m + ' minutes' }))} /></Row>
          <Row title="Lock now"><Button size="sm" onClick={() => useSession.getState().setLocked(true)}>Lock workspace</Button></Row>
          <Row title="Devices & sessions"><Button size="sm" onClick={() => useNav.getState().go('security')}>Manage devices</Button></Row>
        </>}
        {sec === 'startup' && <>
          <h2>Startup & window</h2>
          <Row title="Open at login"><Toggle label="Open at login" checked={s.openAtLogin} onChange={(v) => s.set({ openAtLogin: v })} /></Row>
          <Row title="Start minimised to tray / menu bar"><Toggle label="Start minimised" checked={s.startMinimized} onChange={(v) => s.set({ startMinimized: v })} /></Row>
          <Row title="Show tray / menu bar icon"><Toggle label="Tray icon" checked={s.trayIcon} onChange={(v) => s.set({ trayIcon: v })} /></Row>
        </>}
        {sec === 'account' && <>
          <h2>Account</h2>
          <div className="row gap-12 mb-12"><Avatar name={me.name} size={44} /><div className="cell-main"><b>{me.name}</b><small>{me.email || 'Signed in with Google'} · {me.role}</small></div></div>
          <Row title="Profile"><Button size="sm" onClick={() => useNav.getState().go('profile')}>Open profile</Button></Row>
          <Row title="Sign out" desc="Removes the online session. Encrypted local data stays on this device."><Button size="sm" variant="danger" onClick={() => useSession.getState().signOut()}>Sign out</Button></Row>
        </>}
        {sec === 'developer' && previewEnabled && <>
          <h2>Developer</h2>
          <p className="callout amber">Development build only. These controls are compiled out of release builds.</p>
          <Row title="Preview as" desc="Switch between the five founders and a staff account."><DevRoleSwitcher inline /></Row>
          <Row title="Simulate offline"><Toggle label="Simulate offline" checked={!useNav.getState().online} onChange={(v) => useNav.getState().setOnline(!v)} /></Row>
          <Row title="Stored settings"><code className="muted">{JSON.stringify(Object.keys(defaultSettings).length)} keys · ascelstack.settings</code></Row>
        </>}
        {sec === 'about' && <>
          <h2>About</h2>
          <Props items={[['Application', 'AscelStack One'], ['Version', __APP_VERSION__], ['Runtime', 'Tauri 2 · React 19'], ['Auth', 'Clerk (Google) → Worker API → Supabase'], ['Updates', 'Signed updates — not yet configured']]} />
        </>}
      </div>
    </div>
  </div>;
}

/* ───────────────────────── Company & permissions (live) ───────────────────────── */
type CompanyValue = { legalName?: string; gstin?: string | null; state?: string; stateCode?: string; address?: string; quoteValidityDays?: number; invoiceDueDays?: number };
type SettingRow = { id: string; rev?: number; key: string; value: CompanyValue; public: boolean };
const sampleCompany: SettingRow[] = [{ id: 'company', rev: 1, key: 'company', public: false, value: { legalName: 'AscelStack Technologies Pvt. Ltd.', state: 'West Bengal', stateCode: '19', gstin: null, quoteValidityDays: 15, invoiceDueDays: 15 } }];

function CompanySettings() {
  const settings = useRecords<SettingRow>('settings', sampleCompany);
  const row = settings.rows.find((r) => r.key === 'company');
  const toForm = (v: CompanyValue = {}) => ({ legalName: v.legalName ?? '', gstin: v.gstin ?? '', state: v.state ?? '', stateCode: v.stateCode ?? '', address: v.address ?? '', quoteValidityDays: String(v.quoteValidityDays ?? 15), invoiceDueDays: String(v.invoiceDueDays ?? 15) });
  const [f, setF] = useState(() => toForm(row?.value));
  const [synced, setSynced] = useState(row?.rev);
  if (row && row.rev !== synced) { setSynced(row.rev); setF(toForm(row.value)); }
  const gstinOk = !f.gstin || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstin);
  const valid = f.legalName.trim() && /^\d{2}$/.test(f.stateCode) && gstinOk && Number(f.quoteValidityDays) > 0 && Number(f.invoiceDueDays) >= 0;
  async function save() {
    const value = { ...row?.value, legalName: f.legalName.trim(), gstin: f.gstin || null, state: f.state.trim(), stateCode: f.stateCode, address: f.address.trim(), quoteValidityDays: Number(f.quoteValidityDays), invoiceDueDays: Number(f.invoiceDueDays) };
    const saved = row ? await settings.update(row, { value }) : await settings.create({ key: 'company', public: false, value });
    if (saved) toast('Company details saved');
  }
  return <>
    <h2>Company</h2>
    <p className="muted mb-12">Used on quotations, invoices and for GST. The state code decides CGST + SGST (same state) or IGST.</p>
    {settings.error ? <ErrorState title="Couldn’t load company settings" body={settings.error} /> : <>
      <Row title="Legal name"><input className="input" value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} /></Row>
      <Row title="GSTIN" desc={gstinOk ? undefined : 'Enter a valid 15-character GSTIN'}><input className="input" value={f.gstin} maxLength={15} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></Row>
      <Row title="Registered address"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Row>
      <Row title="State"><input className="input" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Row>
      <Row title="GST state code" desc="Two digits, e.g. 19 for West Bengal."><input className="input w-80" value={f.stateCode} maxLength={2} onChange={(e) => setF({ ...f, stateCode: e.target.value.replace(/\D/g, '') })} /></Row>
      <Row title="Quotation validity (days)"><input className="input w-80" inputMode="numeric" value={f.quoteValidityDays} onChange={(e) => setF({ ...f, quoteValidityDays: e.target.value.replace(/\D/g, '') })} /></Row>
      <Row title="Invoice due after (days)"><input className="input w-80" inputMode="numeric" value={f.invoiceDueDays} onChange={(e) => setF({ ...f, invoiceDueDays: e.target.value.replace(/\D/g, '') })} /></Row>
      <div className="row mt-12"><Button variant="primary" disabled={!valid} onClick={() => void save()}>Save company details</Button></div>
    </>}
  </>;
}

const roles = ['CTO', 'CFO', 'COO', 'CMO', 'Staff'] as const;
const scopes: { value: Scope; label: string }[] = [{ value: 'none', label: 'None' }, { value: 'own', label: 'Own' }, { value: 'all', label: 'All' }];

function AccessSettings({ canEdit }: { canEdit: boolean }) {
  const live = useIsLive();
  const [data, setData] = useState<{ resources: { name: string; founderOnly: boolean; writable: boolean }[]; permissions: Permission[] } | null>(null);
  const [error, setError] = useState('');
  const [role, setRole] = useState<(typeof roles)[number]>('Staff');
  useEffect(() => { if (live) workspace.permissions().then(setData).catch((e) => setError(errorMessage(e))); }, [live]);
  async function change(p: Permission, next: Partial<Permission>) {
    const updated = { ...p, ...next };
    try {
      await workspace.setPermission(updated);
      setData((d) => d && { ...d, permissions: d.permissions.map((x) => (x.resource === p.resource && x.role === p.role ? updated : x)) });
      toast(`${p.role} · ${p.resource} updated`);
    } catch (e) { toast(errorMessage(e)); }
  }
  return <>
    <h2>Roles & permissions</h2>
    <p className="muted mb-12">The CEO always has full access. “Own” means records the person created or is assigned to. Enforced by the database, not by this screen.{!canEdit && ' Only the CEO can change permissions.'}</p>
    {!live ? <EmptyState title="Available when signed in" body="Permissions are stored in the company database. Sign in to view or change them." />
      : error ? <ErrorState title="Couldn’t load permissions" body={error} />
      : !data ? <p className="muted">Loading…</p>
      : <>
        <Row title="Role"><Segmented options={roles.map((r) => ({ key: r, label: r }))} value={role} onChange={setRole} /></Row>
        <DataTable dense rows={data.permissions.filter((p) => p.role === role).map((p) => ({ ...p, id: p.resource }))} columns={[
          { key: 'r', header: 'Area', render: (p) => <b>{p.resource.replace('_', ' ')}</b> },
          { key: 'rd', header: 'Read', render: (p) => canEdit ? <Select label={`${p.resource} read`} value={p.read} onChange={(v) => void change(p, { read: v as Scope })} options={scopes} /> : p.read },
          { key: 'w', header: 'Write', render: (p) => canEdit && data.resources.find((r) => r.name === p.resource)?.writable !== false
            ? <Select label={`${p.resource} write`} value={p.write} onChange={(v) => void change(p, { write: v as Scope })} options={scopes} /> : p.write },
          { key: 'd', header: 'Delete', render: (p) => canEdit ? <Toggle label={`${p.resource} delete`} checked={p.delete} onChange={(v) => void change(p, { delete: v })} /> : (p.delete ? 'Yes' : 'No') },
        ]} />
      </>}
  </>;
}

/* ───────────────────────── Profile ───────────────────────── */
export function Profile() {
  const me = useMember();
  const go = useNav((s) => s.go);
  const home = byKey(me.role === 'Staff' ? 'my-work' : me.role.toLowerCase());
  return <div className="page narrow">
    <PageHeader eyebrow="ACCOUNT" title="Profile" />
    <Card><div className="profile-head"><Avatar name={me.name} size={56} /><div><h2>{me.name}</h2><p className="muted">{me.title} · {me.role === 'Staff' ? 'Staff' : 'Founder'}</p></div></div>
      <Props items={[['Email', me.email || 'Google account via Clerk'], ['Role', me.role], ['Workspace', me.role === 'Staff' ? 'Staff workspace' : 'Executive workspace'], ['Dashboard', home?.label ?? '—'], ['Sign-in', 'Google (Clerk) · device-bound session'], ['Offline access', me.role === 'Staff' ? '24 hours' : '72 hours']]} />
      <div className="row gap-8 mt-12"><Button icon={UserRound} onClick={() => toast('Profile details are managed in Google / Clerk')}>Edit profile</Button><Button onClick={() => go('settings')}>Preferences</Button><Button onClick={() => go('security')}>My devices</Button></div>
    </Card>
  </div>;
}
