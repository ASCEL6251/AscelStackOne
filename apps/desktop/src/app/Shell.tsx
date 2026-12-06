import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { previewEnabled } from './flags';
import { isTauri } from '@tauri-apps/api/core';
import {
  ArrowLeft, ArrowRight, Bell, Check, ChevronDown, ChevronRight, CircleUser, Cloud, CloudOff, Command, CornerDownLeft, Eye, FilePlus2,
  FlaskConical, LockKeyhole, LogOut, Minus, PanelLeft, Pin, PinOff, Plus, Search, Settings, Square, UserPlus, X,
} from 'lucide-react';
import { byKey, canAccess, groups, homeFor, modules, type Module } from './modules';
import { isFounder, useNav, useSettings } from './store';
import { useIsLive, useSession } from './session';
import { useRecords, workspace } from './workspace';
import { useScheduledBackups } from './backup';
import { Avatar, Button, Kbd, Skeleton, Toasts, ErrorState, cx, isMac, mod, toast } from './ui';
import { customers, leads, notificationsSeed, previewMembers, quotations, staff } from './data';

const desktopMac = isMac;

function useVisibleModules() {
  const role = useSession((s) => s.session!.member.role);
  const hidden = useSettings((s) => s.hiddenModules);
  return useMemo(() => modules.filter((m) => canAccess(m, role) && !m.hidden && !hidden.includes(m.key)), [role, hidden]);
}

/* ───────────────────────── Titlebar ───────────────────────── */
function Titlebar() {
  const { back, forward, goBack, goForward, route, setPalette, setNotifications, notifications, online } = useNav();
  const chrome = useSettings((s) => s.chrome);
  const set = useSettings((s) => s.set);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const { unread } = useAlerts();
  const platform = chrome === 'auto' ? (desktopMac ? 'macos' : 'windows') : chrome;
  const native = isTauri();
  const current = byKey(route.page);
  return <header className={cx('titlebar', 'chrome-' + platform)} data-tauri-drag-region>
    {platform === 'macos' && <div className="traffic" data-tauri-drag-region>{!native && <><i className="r" /><i className="y" /><i className="g" /></>}</div>}
    <div className="tb-left" data-tauri-drag-region>
      <Button variant="ghost" size="sm" icon={PanelLeft} onClick={() => set({ sidebarCollapsed: !collapsed })} aria-label="Toggle sidebar" title={`Toggle sidebar (${mod}B)`} />
      <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={goBack} disabled={!back.length} aria-label="Back" title={`Back (${mod}[)`} />
      <Button variant="ghost" size="sm" icon={ArrowRight} onClick={goForward} disabled={!forward.length} aria-label="Forward" title={`Forward (${mod}])`} />
      <span className="tb-crumb" data-tauri-drag-region>{current?.group}<ChevronRight size={12} />{current?.label}</span>
    </div>
    <button className="tb-search" onClick={() => setPalette(true)}><Search size={13} /><span>Search or jump to…</span><Kbd>{mod}K</Kbd></button>
    <div className="tb-right" data-tauri-drag-region>
      <button className={cx('sync-pill', !online && 'offline')} onClick={() => useNav.getState().go('sync')} title="Synchronization status">
        {online ? <Cloud size={13} /> : <CloudOff size={13} />}<span>{online ? 'Synced 2m ago' : 'Offline · 4 queued'}</span>
      </button>
      <button className={cx('icon-btn', notifications && 'active')} onClick={() => setNotifications(!notifications)} aria-label={`Notifications, ${unread} unread`}>
        <Bell size={15} />{unread > 0 && <span className="dot-count">{unread}</span>}
      </button>
      {platform === 'windows' && !native && <div className="win-controls" aria-hidden="true"><span><Minus size={14} /></span><span><Square size={11} /></span><span className="close"><X size={14} /></span></div>}
    </div>
  </header>;
}

/* ───────────────────────── Sidebar ───────────────────────── */
function Sidebar() {
  const member = useSession((s) => s.session!.member);
  const source = useSession((s) => s.session!.source);
  const { route, go, setPalette } = useNav();
  const s = useSettings();
  const visible = useVisibleModules();
  const [closed, setClosed] = useState<string[]>([]);
  const [menu, setMenu] = useState(false);
  const [newMenu, setNewMenu] = useState(false);
  const dragging = useRef(false);
  const collapsed = s.sidebarCollapsed;
  const pinned = s.pinned.map(byKey).filter((m): m is Module => !!m && visible.includes(m));

  useEffect(() => {
    const move = (e: PointerEvent) => { if (dragging.current) s.set({ sidebarWidth: Math.max(200, Math.min(360, e.clientX)) }); };
    const up = () => { dragging.current = false; document.body.classList.remove('resizing'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [s]);

  const item = (m: Module, ownRole?: boolean) => {
    const founderDash = m.group === 'Founder dashboards';
    const readOnly = founderDash && !ownRole;
    return <button key={m.key} className={cx('nav-item', route.page === m.key && 'active', ownRole && 'own-dash')} onClick={() => go(m.key)}
    aria-current={route.page === m.key ? 'page' : undefined} title={collapsed ? m.label + (ownRole ? ' — your dashboard' : readOnly ? ' — read-only' : '') : readOnly ? 'Read-only — another founder’s dashboard' : ownRole ? 'Your dashboard' : undefined}
    onContextMenu={(e) => { e.preventDefault(); s.togglePin(m.key); toast(s.pinned.includes(m.key) ? `Unpinned ${m.label}` : `Pinned ${m.label}`); }}>
    <m.icon size={15} strokeWidth={1.9} />
    {!collapsed && <span className="nav-label">{m.group === 'Founder dashboards' ? m.label + ' dashboard' : m.label}</span>}
    {!collapsed && ownRole && <span className="you-tag">You</span>}
    {!collapsed && readOnly && <Eye size={12} className="ro-lock" aria-label="Read-only" />}
    {!collapsed && s.sidebarCounts && m.count ? <span className="nav-count">{m.count}</span> : null}
  </button>;
  };

  return <aside className={cx('sidebar', collapsed && 'collapsed')} style={{ width: collapsed ? 52 : s.sidebarWidth }} aria-label="Main navigation">
    <div className="sb-head">
      <button className="workspace-switch" onClick={() => setMenu(!menu)} aria-expanded={menu}>
        <span className="ws-mark"><img src="/brand/mark.svg" alt="" className="logo-light" /><img src="/brand/mark-light.svg" alt="" className="logo-dark" /></span>
        {!collapsed && <><span className="ws-name"><b>AscelStack One</b><small>{isFounder(member.role) ? 'Executive · ' + member.role : 'Staff workspace'}</small></span><ChevronDown size={13} className="faint" /></>}
      </button>
      {menu && <div className="popover ws-menu" onMouseLeave={() => setMenu(false)}>
        <div className="pop-head"><Avatar name={member.name} size={28} /><div><b>{member.name}</b><small>{member.email}</small></div></div>
        <button onClick={() => { go('profile'); setMenu(false); }}><CircleUser size={14} />Profile</button>
        <button onClick={() => { go('settings'); setMenu(false); }}><Settings size={14} />Settings<Kbd>{mod},</Kbd></button>
        <button onClick={() => { useSession.getState().setLocked(true); setMenu(false); }}><LockKeyhole size={14} />Lock workspace<Kbd>{mod}L</Kbd></button>
        <hr />
        <button className="danger" onClick={() => useSession.getState().signOut()}><LogOut size={14} />Sign out</button>
      </div>}
    </div>
    <div className="sb-actions">
      {collapsed ? <Button variant="ghost" icon={Search} onClick={() => setPalette(true)} aria-label="Search" /> : <>
        <button className="sb-search" onClick={() => setPalette(true)}><Search size={13} />Search<Kbd>{mod}K</Kbd></button>
        <div className="new-wrap">
          <Button variant="secondary" icon={Plus} aria-label="Create new" onClick={() => setNewMenu(!newMenu)} />
          {newMenu && <div className="popover new-menu" onMouseLeave={() => setNewMenu(false)}>
            <button onClick={() => { go('crm', 'new'); setNewMenu(false); }}><UserPlus size={14} />New lead</button>
            <button onClick={() => { go('quote-builder'); setNewMenu(false); }}><FilePlus2 size={14} />New quotation</button>
            <button onClick={() => { go('agreement-builder'); setNewMenu(false); }}><FilePlus2 size={14} />New agreement</button>
            <button onClick={() => { go('projects', 'new'); setNewMenu(false); }}><Plus size={14} />New project</button>
          </div>}
        </div>
      </>}
    </div>
    <nav className="sb-nav">
      {pinned.length > 0 && <div className="nav-group">
        {!collapsed && <div className="group-label static">Pinned</div>}
        {pinned.map((m) => item(m))}
      </div>}
      {groups.map((g) => {
        const items = visible.filter((m) => m.group === g);
        if (!items.length) return null;
        const isClosed = closed.includes(g);
        return <div className="nav-group" key={g}>
          {!collapsed && s.sidebarGroups && <button className="group-label" onClick={() => setClosed(isClosed ? closed.filter((x) => x !== g) : [...closed, g])} aria-expanded={!isClosed}>
            {g}<ChevronDown size={11} className={isClosed ? 'rot' : ''} /></button>}
          {(!isClosed || collapsed) && items.map((m) => item(m, m.group === 'Founder dashboards' && m.key === member.role.toLowerCase()))}
        </div>;
      })}
    </nav>
    <div className="sb-foot">
      {previewEnabled && source === 'preview' && !collapsed && <DevRoleSwitcher />}
      <button className={cx('nav-item', route.page === 'settings' && 'active')} onClick={() => go('settings')} title={collapsed ? 'Settings' : undefined}><Settings size={15} />{!collapsed && <span className="nav-label">Settings</span>}</button>
      <button className={cx('nav-item profile-item', route.page === 'profile' && 'active')} onClick={() => go('profile')} title={collapsed ? member.name : undefined}>
        <Avatar name={member.name} size={20} />{!collapsed && <span className="nav-label"><b>{member.name}</b><small>{member.role === 'Staff' ? member.title : member.role}</small></span>}
      </button>
    </div>
    {!collapsed && <div className="sb-resize" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabIndex={0}
      onPointerDown={() => { dragging.current = true; document.body.classList.add('resizing'); }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') s.set({ sidebarWidth: Math.max(200, s.sidebarWidth - 12) }); if (e.key === 'ArrowRight') s.set({ sidebarWidth: Math.min(360, s.sidebarWidth + 12) }); }}
      onDoubleClick={() => s.set({ sidebarWidth: 248 })} />}
  </aside>;
}

export function DevRoleSwitcher({ inline }: { inline?: boolean }) {
  const member = useSession((s) => s.session!.member);
  const previewAs = useSession((s) => s.previewAs);
  if (!previewEnabled) return null;
  return <label className={cx('dev-switch', inline && 'inline')} title="Development-only. Compiled out of release builds.">
    <span><FlaskConical size={12} /> DEV · preview as</span>
    <select value={member.id} onChange={(e) => { const m = previewMembers.find((p) => p.id === e.target.value)!; previewAs(m); useNav.getState().go(homeFor(m.role)); }}>
      {previewMembers.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}
    </select>
  </label>;
}

/* ───────────────────────── Command palette ───────────────────────── */
type Cmd = { id: string; label: string; hint?: string; group: string; icon?: Module['icon']; run: () => void };

function CommandPalette() {
  const { palette, setPalette, go } = useNav();
  const settings = useSettings();
  const role = useSession((s) => s.session!.member.role);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const live = useIsLive();
  const [found, setFound] = useState<Cmd[]>([]);

  /* Signed in, records come from a server-side search (the API applies the member's read scope). */
  useEffect(() => {
    const term = q.trim();
    if (!live || term.length < 2) { setFound([]); return; }
    let current = true;
    const timer = setTimeout(() => {
      type Row = { id: string; company?: string; name?: string; number?: string; stage?: string; city?: string; customer?: string };
      const search = (resource: 'leads' | 'customers' | 'quotations') => workspace.list<Row>(resource, { q: term }).then((r) => r.records.slice(0, 8)).catch(() => [] as Row[]);
      void Promise.all([search('leads'), search('customers'), search('quotations')]).then(([l, c, x]) => {
        if (!current) return;
        setFound([
          ...l.map((r) => ({ id: 'l-' + r.id, label: r.company ?? '', hint: 'Lead · ' + (r.stage ?? ''), group: 'Leads', run: () => go('crm', r.id) })),
          ...c.map((r) => ({ id: 'c-' + r.id, label: r.name ?? '', hint: 'Customer · ' + (r.city ?? ''), group: 'Customers', run: () => go('customers', r.id) })),
          ...x.map((r) => ({ id: 'q-' + r.id, label: r.number ?? 'Draft quotation', hint: 'Quotation · ' + (r.customer ?? ''), group: 'Quotations', run: () => go('quote-pdf', r.id) })),
        ]);
      });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [q, live, go]);

  const commands = useMemo<Cmd[]>(() => {
    const nav = modules.filter((m) => canAccess(m, role)).map((m) => ({ id: 'go-' + m.key, label: (m.group === 'Founder dashboards' ? m.label + ' dashboard' : m.label), hint: m.keywords, group: 'Go to', icon: m.icon, run: () => go(m.key) }));
    const actions: Cmd[] = [
      { id: 'a-quote', label: 'Create quotation', group: 'Actions', icon: FilePlus2, run: () => go('quote-builder') },
      { id: 'a-lead', label: 'Add lead', group: 'Actions', icon: UserPlus, run: () => go('crm', 'new') },
      { id: 'a-agree', label: 'Draft agreement', group: 'Actions', icon: FilePlus2, run: () => go('agreement-builder') },
      { id: 'a-theme', label: 'Switch to ' + (document.documentElement.dataset.resolved === 'dark' ? 'light' : 'dark') + ' theme', hint: 'appearance', group: 'Actions', icon: Settings, run: () => settings.set({ theme: document.documentElement.dataset.resolved === 'dark' ? 'light' : 'dark' }) },
      { id: 'a-side', label: 'Toggle sidebar', group: 'Actions', icon: PanelLeft, run: () => settings.set({ sidebarCollapsed: !settings.sidebarCollapsed }) },
      { id: 'a-lock', label: 'Lock workspace', group: 'Actions', icon: LockKeyhole, run: () => useSession.getState().setLocked(true) },
      ...(live ? [] : [{ id: 'a-sync', label: 'Sync now', group: 'Actions', icon: Cloud, run: () => toast('Sync started — 2 operations pushed') }]),
    ];
    const records: Cmd[] = live ? found : [
      ...leads.map((l) => ({ id: 'l-' + l.id, label: l.company, hint: 'Lead · ' + l.stage + ' · ' + l.contact, group: 'Leads', run: () => go('crm', l.id) })),
      ...customers.map((c) => ({ id: 'c-' + c.id, label: c.name, hint: 'Customer · ' + c.city, group: 'Customers', run: () => go('customers', c.id) })),
      ...quotations.map((x) => ({ id: 'q-' + x.id, label: x.number, hint: 'Quotation · ' + x.customer, group: 'Quotations', run: () => go('quote-pdf', x.id) })),
      ...(isFounder(role) ? staff.map((p) => ({ id: 's-' + p.id, label: p.name, hint: 'Staff · ' + p.designation, group: 'People', run: () => go('staff', p.id) })) : []),
    ];
    return [...actions, ...nav, ...records];
  }, [role, go, settings, live, found]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (live && term.length >= 2) {
      const matched = commands.filter((c) => !['Leads', 'Customers', 'Quotations'].includes(c.group) && (c.label + ' ' + (c.hint ?? '')).toLowerCase().includes(term));
      return [...matched, ...found].slice(0, 40);
    }
    if (!term) return commands.filter((c) => c.group !== 'Leads' && c.group !== 'Customers' && c.group !== 'Quotations' && c.group !== 'People').slice(0, 30);
    return commands.filter((c) => (c.label + ' ' + (c.hint ?? '')).toLowerCase().includes(term)).slice(0, 40);
  }, [q, commands, live, found]);

  useEffect(() => { setI(0); }, [q]);
  useEffect(() => { if (palette) { setQ(''); setI(0); } }, [palette]);
  useEffect(() => { listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }); }, [i]);
  if (!palette) return null;

  let lastGroup = '';
  return <div className="palette-backdrop" onMouseDown={() => setPalette(false)}>
    <div className="palette" role="dialog" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
      <div className="palette-input"><Command size={15} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a command or search leads, customers, quotations…"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(results.length - 1, x + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
          if (e.key === 'Enter' && results[i]) { results[i].run(); setPalette(false); }
          if (e.key === 'Escape') setPalette(false);
        }} /><Kbd>esc</Kbd></div>
      <div className="palette-list" ref={listRef} role="listbox">
        {!results.length && <p className="palette-empty">No results for “{q}”.</p>}
        {results.map((c, idx) => {
          const header = c.group !== lastGroup ? (lastGroup = c.group) : null;
          return <div key={c.id}>
            {header && <div className="palette-group">{header}</div>}
            <button role="option" aria-selected={idx === i} data-active={idx === i} className={cx('palette-item', idx === i && 'active')} onMouseMove={() => setI(idx)} onClick={() => { c.run(); setPalette(false); }}>
              {c.icon ? <c.icon size={14} /> : <span className="dot" />}<span>{c.label}</span>{c.hint && <small>{c.group === 'Go to' ? '' : c.hint}</small>}{idx === i && <CornerDownLeft size={12} className="faint ml-auto" />}
            </button>
          </div>;
        })}
      </div>
      <div className="palette-foot"><span><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span><span><Kbd>↵</Kbd> open</span><span>Right-click a sidebar item to pin it</span></div>
    </div>
  </div>;
}

/* ───────────────────────── Notifications ───────────────────────── */
type Alert = { id: string; title: string; body: string; when: string; page: string; unread: boolean; param?: string };
/** Signed in, notifications are the approvals waiting on this member (the server only returns ones they may see). */
function useAlerts() {
  const live = useIsLive();
  const approvals = useRecords<{ id: string; rev?: number; title: string; type: string; requester: string; status: string; submitted?: string }>('approvals', []);
  const [read, setRead] = useState<Set<string>>(() => new Set());
  const [seed, setSeed] = useState<Alert[]>(notificationsSeed);
  const items: Alert[] = live
    ? approvals.rows.filter((a) => a.status === 'Pending').map((a) => ({ id: a.id, title: 'Approval needed · ' + a.type, body: `${a.title} — ${a.requester}`, when: a.submitted ?? '', page: 'approvals', param: a.id, unread: !read.has(a.id) }))
    : seed;
  const markRead = (id?: string) => live
    ? setRead((r) => new Set([...r, ...(id ? [id] : items.map((n) => n.id))]))
    : setSeed((list) => list.map((n) => (!id || n.id === id ? { ...n, unread: false } : n)));
  return { items, markRead, unread: items.filter((n) => n.unread).length };
}

function NotificationsPanel() {
  const { notifications, setNotifications, go } = useNav();
  const { items, markRead } = useAlerts();
  if (!notifications) return null;
  return <div className="popover notif-panel" role="dialog" aria-label="Notifications">
    <header><b>Notifications</b><Button variant="ghost" size="sm" icon={Check} onClick={() => markRead()}>Mark all read</Button></header>
    {!items.length && <p className="pad muted">You’re all caught up.</p>}
    {items.map((n) => <button key={n.id} className={cx('notif', n.unread && 'unread')} onClick={() => { markRead(n.id); setNotifications(false); go(n.page, n.param); }}>
      <i /><div><b>{n.title}</b><p>{n.body}</p></div><small>{n.when}</small>
    </button>)}
    <footer><button className="link" onClick={() => { setNotifications(false); go('settings', 'notifications'); }}>Notification preferences</button></footer>
  </div>;
}

/* ───────────────────────── Lock screen ───────────────────────── */
function LockScreen() {
  const { locked, setLocked, session, signOut } = useSession();
  if (!locked || !session) return null;
  return <div className="lock-screen" role="dialog" aria-label="Workspace locked">
    <div className="lock-card">
      <LockKeyhole size={22} />
      <h2>Workspace locked</h2>
      <p>{session.member.name} · {session.member.role}. Your unsynced work is saved locally and encrypted.</p>
      <Button variant="primary" autoFocus onClick={() => setLocked(false)}>{session.source === 'live' ? 'Unlock with device credential' : 'Unlock'}</Button>
      <button className="link" onClick={signOut}>Sign out instead</button>
    </div>
  </div>;
}

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (this.state.error) return <div className="page"><ErrorState title="This screen failed to load" body={this.state.error.message} action={<Button onClick={() => this.setState({ error: null })}>Try again</Button>} /></div>;
    return this.props.children;
  }
}

/* ───────────────────────── Shell ───────────────────────── */
export function AppShell() {
  const member = useSession((s) => s.session!.member);
  const { route, go, goBack, goForward, setPalette } = useNav();
  const settings = useSettings();
  const mainRef = useRef<HTMLElement>(null);
  useScheduledBackups();

  // Initial landing page
  useEffect(() => {
    const target = settings.restoreLastPage ? settings.lastPage : settings.landing;
    const m = byKey(target) ?? byKey(settings.landing);
    const page = m && canAccess(m, member.role) ? m.key : homeFor(member.role);
    useNav.setState({ route: { page }, back: [], forward: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member.id]);

  // Guard: never render a module the role cannot access
  const current = byKey(route.page);
  const allowed = current && canAccess(current, member.role);

  // Shortcuts
  const onKey = useCallback((e: KeyboardEvent) => {
    const meta = isMac ? e.metaKey : e.ctrlKey;
    if (meta && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(!useNav.getState().palette); }
    else if (meta && e.key === ',') { e.preventDefault(); go('settings'); }
    else if (meta && e.key.toLowerCase() === 'b') { e.preventDefault(); settings.set({ sidebarCollapsed: !useSettings.getState().sidebarCollapsed }); }
    else if (meta && e.key === '[') { e.preventDefault(); goBack(); }
    else if (meta && e.key === ']') { e.preventDefault(); goForward(); }
    else if (meta && e.key.toLowerCase() === 'l') { e.preventDefault(); useSession.getState().setLocked(true); }
    else if (meta && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); go('quote-builder'); }
    else if (meta && /^[1-9]$/.test(e.key)) {
      const pins = useSettings.getState().pinned.map(byKey).filter((m): m is Module => !!m && canAccess(m, member.role));
      const target = pins[Number(e.key) - 1]; if (target) { e.preventDefault(); go(target.key); }
    } else if (e.key === 'Escape') { useNav.getState().setNotifications(false); }
  }, [go, goBack, goForward, setPalette, settings, member.role]);
  useEffect(() => { window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onKey]);

  // Inactivity lock
  useEffect(() => {
    let last = Date.now();
    const mark = () => { last = Date.now(); };
    const t = setInterval(() => { if (Date.now() - last > useSettings.getState().lockMinutes * 60_000) useSession.getState().setLocked(true); }, 15_000);
    window.addEventListener('pointerdown', mark); window.addEventListener('keydown', mark);
    return () => { clearInterval(t); window.removeEventListener('pointerdown', mark); window.removeEventListener('keydown', mark); };
  }, []);

  // Online/offline indicator
  useEffect(() => {
    const on = () => useNav.getState().setOnline(true), off = () => useNav.getState().setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
    document.title = (current?.label ?? 'Workspace') + ' · AscelStack One';
  }, [route.page, route.param, current]);

  const Page = allowed ? current!.page : null;
  return <div className="shell">
    <Titlebar />
    <div className="shell-body">
      <Sidebar />
      <main className="main" ref={mainRef} id="main">
        <Boundary resetKey={route.page + (route.param ?? '')}>
          <Suspense fallback={<div className="page"><Skeleton /></div>}>
            {Page ? <Page key={route.page + (route.param ?? '')} param={route.param} /> : <div className="page"><ErrorState title="You don’t have access to this module" body="Ask a founder to update your permissions." action={<Button onClick={() => go(homeFor(member.role))}>Go to my workspace</Button>} /></div>}
          </Suspense>
        </Boundary>
      </main>
      <NotificationsPanel />
    </div>
    <CommandPalette />
    <LockScreen />
    <Toasts />
  </div>;
}

export { Pin, PinOff };
