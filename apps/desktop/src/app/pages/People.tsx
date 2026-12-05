import { useEffect, useState } from 'react';
import { Ban, Check, Clock, LogIn, LogOut, Mail, MapPin, Megaphone, Pin, Plus, Send, ShieldCheck, UserPlus, X } from 'lucide-react';
import { Bars, Donut, TrendChart } from '../charts';
import { announcements as seedAnn, approvalsSeed, attendance, campaigns as seedCampaigns, contentCalendar, leadSources, leaveRequests, revenueSeries, staff, type Approval, type Staff } from '../data';
import { errorMessage } from '../../liveApi';
import { fmtDate, money, moneyShort } from '../format';
import { useIsLive, useMember } from '../session';
import { notifyChanged, toPaise, useRecords, useWorkspaceCall, workspace, type WorkspaceMember } from '../workspace';
import { isFounder } from '../store';
import { Avatar, Badge, Button, Card, DataTable, Drawer, EmptyState, ErrorState, Field, Kpi, Modal, PageHeader, Props, SearchInput, Segmented, Select, Tabs, Toggle, Toolbar, cx, toast } from '../ui';

/* ───────────────────────── Staff management ───────────────────────── */
const permissionGroups: [string, string[]][] = [
  ['Sales', ['View own leads', 'View team leads', 'Create quotations', 'Approve quotations', 'Create agreements']],
  ['Finance', ['View own payslips', 'View invoices for own customers', 'Record payments', 'View company financials']],
  ['Work', ['View assigned projects', 'Create projects', 'Manage tasks']],
  ['Admin', ['Invite staff', 'Approve devices', 'Manage backups']],
];
const defaults = new Set(['View own leads', 'Create quotations', 'Create agreements', 'View own payslips', 'View invoices for own customers', 'View assigned projects', 'Manage tasks']);

export function StaffManagement({ param }: { param?: string }) {
  return useIsLive() ? <LiveStaff /> : <PreviewStaff param={param} />;
}

function LiveStaff() {
  const me = useMember();
  const canManage = ['CEO', 'COO'].includes(me.role);
  const { data: members = [], error, loading, reload } = useWorkspaceCall(() => workspace.members());
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string>();
  const open = members.find((m) => m.id === openId);
  const [invite, setInvite] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', title: '', department: 'Sales', discountLimit: '5' });
  const rows = members.filter((m) => !q || (m.name + (m.email ?? '') + (m.title ?? '')).toLowerCase().includes(q.toLowerCase()));
  const act = async (task: () => Promise<unknown>, message: string) => { try { await task(); toast(message); await reload(); } catch (e) { toast(errorMessage(e)); } };
  const sendInvite = () => act(async () => {
    await workspace.invite({ email: form.email.trim().toLowerCase(), name: form.name.trim(), title: form.title.trim() || undefined, department: form.department, discountLimit: Number(form.discountLimit) || 0 });
    setInvite(false); setForm({ ...form, email: '', name: '', title: '' });
  }, 'Invitation saved — they can sign in with that Google account and enroll a device');
  return <div className="page">
    <PageHeader eyebrow="PEOPLE" title="Staff management" subtitle="Invite by Google account · access needs an approved desktop device" actions={canManage && <Button variant="primary" icon={UserPlus} onClick={() => setInvite(true)}>Invite staff</Button>} />
    <div className="kpis compact"><Kpi label="Active members" value={members.filter((m) => m.active && !m.invited).length} /><Kpi label="Pending invites" value={members.filter((m) => m.invited && m.active).length} /><Kpi label="Founders" value={members.filter((m) => m.role !== 'Staff').length} /><Kpi label="Deactivated" value={members.filter((m) => !m.active).length} /></div>
    {error && <ErrorState title="Couldn’t load members" body={error} action={<Button onClick={() => void reload()}>Retry</Button>} />}
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search people…" /></Toolbar>
    <Card flush><DataTable rows={rows} onRowClick={(m) => setOpenId(m.id)} selected={openId} empty={<EmptyState title={loading ? 'Loading…' : 'No members'} />} columns={[
      { key: 'n', header: 'Name', render: (m) => <span className="row gap-8"><Avatar name={m.name} size={26} /><span className="cell-main"><b>{m.name}</b><small>{m.email ?? m.title ?? ''}</small></span></span>, sort: (m) => m.name },
      { key: 'r', header: 'Role', render: (m) => <span className="cell-main">{m.title ?? m.role}<small>{m.role}{m.department ? ' · ' + m.department : ''}</small></span> },
      ...(me.role !== 'Staff' ? [{ key: 'dl', header: 'Disc. limit', render: (m: WorkspaceMember) => m.discountLimit !== undefined ? m.discountLimit + '%' : '—', align: 'right' as const },
        { key: 'dv', header: 'Devices', render: (m: WorkspaceMember) => m.devices ?? '—', align: 'center' as const }] : []),
      { key: 's', header: 'Status', render: (m) => <Badge>{!m.active ? 'Suspended' : m.invited ? 'Invited' : 'Active'}</Badge> },
    ]} /></Card>
    <Drawer open={!!open} onClose={() => setOpenId(undefined)} title={open?.name}>{open && <>
      <Props items={[['Email', open.email ?? '—'], ['Role', open.role], ['Title', open.title ?? '—'], ['Department', open.department ?? '—'], ['Discount limit', open.discountLimit !== undefined ? open.discountLimit + '%' : '—'], ['Approved devices', open.devices ?? '—'], ['Joined', open.joined ? fmtDate(open.joined) : '—']]} />
      {canManage && open.role === 'Staff' && <MemberControls member={open} onChange={(data, message) => act(() => workspace.updateMember(open, data), message)} />}
      {open.role !== 'Staff' && <p className="callout">Founder accounts are provisioned by the database operator and the Worker’s founder allowlist.</p>}
      <p className="hint">Role permissions are managed in Settings → Permissions.</p>
    </>}</Drawer>
    <Modal open={invite} onClose={() => setInvite(false)} title="Invite staff member" footer={<><Button onClick={() => setInvite(false)}>Cancel</Button><Button variant="primary" icon={Send} disabled={!/^\S+@\S+\.\S+$/.test(form.email) || !form.name.trim()} onClick={() => void sendInvite()}>Save invitation</Button></>}>
      <div className="form-grid">
        <Field label="Google account email *" wide><input className="input" type="email" placeholder="name@gmail.com" autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Full name *"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field><Field label="Department"><Select value={form.department} onChange={(v) => setForm({ ...form, department: v })} options={['Sales', 'Engineering', 'Marketing', 'Operations', 'Finance']} /></Field>
        <Field label="Designation"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Quotation discount limit %"><input className="input num" value={form.discountLimit} onChange={(e) => setForm({ ...form, discountLimit: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
      </div>
      <p className="callout">The person signs in with this Google account in the browser, then a founder approves their desktop device. No email is sent automatically.</p>
    </Modal>
  </div>;
}

function MemberControls({ member, onChange }: { member: WorkspaceMember; onChange: (data: Partial<WorkspaceMember>, message: string) => void }) {
  const [limit, setLimit] = useState(String(member.discountLimit ?? 0));
  const [title, setTitle] = useState(member.title ?? '');
  useEffect(() => { setLimit(String(member.discountLimit ?? 0)); setTitle(member.title ?? ''); }, [member]);
  return <>
    <div className="form-grid mt-12">
      <Field label="Designation"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Discount limit %"><input className="input num" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d.]/g, ''))} /></Field>
    </div>
    <div className="row gap-8 mt-12">
      <Button onClick={() => onChange({ title: title.trim(), discountLimit: Math.min(100, Number(limit) || 0) }, 'Member updated')}>Save</Button>
      {member.active ? <Button variant="danger" icon={Ban} onClick={() => onChange({ active: false }, 'Access suspended — active sessions ended')}>Suspend</Button>
        : <Button onClick={() => onChange({ active: true }, 'Access restored')}>Restore access</Button>}
    </div>
  </>;
}

function PreviewStaff({ param }: { param?: string }) {
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('All departments');
  const [open, setOpen] = useState<Staff | undefined>(() => staff.find((s) => s.id === param));
  const [invite, setInvite] = useState(false);
  const rows = staff.filter((s) => (dept === 'All departments' || s.department === dept) && (!q || (s.name + s.email + s.designation).toLowerCase().includes(q.toLowerCase())));
  return <div className="page">
    <PageHeader eyebrow="PEOPLE" title="Staff management" subtitle="Invite by Gmail · staff can only sign in from enrolled desktop devices" actions={<Button variant="primary" icon={UserPlus} onClick={() => setInvite(true)}>Invite staff</Button>} />
    <div className="kpis compact"><Kpi label="Active staff" value={staff.filter((s) => s.status === 'Active').length} /><Kpi label="Pending invites" value={staff.filter((s) => s.status === 'Invited').length} /><Kpi label="On leave" value={staff.filter((s) => s.status === 'On leave').length} /><Kpi label="Suspended" value={staff.filter((s) => s.status === 'Suspended').length} /></div>
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search staff…" /><Select value={dept} onChange={setDept} options={['All departments', ...new Set(staff.map((s) => s.department))]} /></Toolbar>
    <Card flush><DataTable rows={rows} onRowClick={setOpen} selected={open?.id} columns={[
      { key: 'n', header: 'Name', render: (s) => <span className="row gap-8"><Avatar name={s.name} size={26} /><span className="cell-main"><b>{s.name}</b><small>{s.email}</small></span></span>, sort: (s) => s.name },
      { key: 'id', header: 'Employee ID', render: (s) => <code>{s.employeeId}</code> },
      { key: 'd', header: 'Department', render: (s) => <span className="cell-main">{s.designation}<small>{s.department}</small></span> },
      { key: 'm', header: 'Reports to', render: (s) => s.manager },
      { key: 'dl', header: 'Disc. limit', render: (s) => s.discountLimit + '%', align: 'right' },
      { key: 't', header: 'Target', render: (s) => s.target ? Math.round((s.achieved / s.target) * 100) + '%' : '—', align: 'right' },
      { key: 'dv', header: 'Devices', render: (s) => s.devices, align: 'center' },
      { key: 's', header: 'Status', render: (s) => <Badge>{s.status}</Badge> },
    ]} /></Card>
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open?.name}>{open && <StaffDetail s={open} />}</Drawer>
    <Modal open={invite} onClose={() => setInvite(false)} title="Invite staff member" footer={<><Button onClick={() => setInvite(false)}>Cancel</Button><Button variant="primary" icon={Send} onClick={() => { setInvite(false); toast('Invitation sent via Clerk · account restricted to desktop'); }}>Send invitation</Button></>}>
      <div className="form-grid">
        <Field label="Google account (Gmail) *" wide><input className="input" type="email" placeholder="name@gmail.com" autoFocus /></Field>
        <Field label="Full name"><input className="input" /></Field><Field label="Department"><Select value="Sales" onChange={() => undefined} options={['Sales', 'Engineering', 'Marketing', 'Operations', 'Finance']} /></Field>
        <Field label="Designation"><input className="input" /></Field><Field label="Reporting manager"><Select value="Anika Rao" onChange={() => undefined} options={['Aarav Mehta', 'Diya Shah', 'Rohan Iyer', 'Anika Rao', 'Kabir Sen', 'Priya Das']} /></Field>
        <Field label="Quotation discount limit %"><input className="input num" defaultValue={5} /></Field><Field label="Monthly sales target (₹)"><input className="input num" /></Field>
      </div>
      <p className="callout">Default staff permissions are applied. Fine-tune after the invite is accepted.</p>
    </Modal>
  </div>;
}

function StaffDetail({ s }: { s: Staff }) {
  const [tab, setTab] = useState<'Profile' | 'Permissions' | 'Devices' | 'Performance'>('Profile');
  const [perms, setPerms] = useState(() => new Set(defaults));
  return <>
    <div className="row gap-8 mb-12"><Avatar name={s.name} size={36} /><div className="cell-main"><b>{s.designation}</b><small>{s.department} · since {fmtDate(s.joined)}</small></div><Badge>{s.status}</Badge></div>
    <Tabs tabs={['Profile', 'Permissions', 'Devices', 'Performance'] as const} value={tab} onChange={setTab} />
    {tab === 'Profile' && <><Props items={[['Email', s.email], ['Employee ID', s.employeeId], ['Reports to', s.manager], ['Monthly salary', money(s.salary)], ['Discount limit', s.discountLimit + '%'], ['Sales target', s.target ? money(s.target) : '—']]} />
      <div className="row gap-8 mt-12"><Button icon={Mail}>Message</Button>{s.status === 'Suspended' ? <Button onClick={() => toast('Access restored')}>Restore access</Button> : <Button variant="danger" icon={Ban} onClick={() => toast('Access suspended — sessions revoked on reconnect or lease expiry')}>Suspend</Button>}</div></>}
    {tab === 'Permissions' && <>{permissionGroups.map(([g, list]) => <div key={g} className="perm-group"><h4>{g}</h4>{list.map((p) => <div key={p} className="setting-row"><span>{p}{['Approve quotations', 'View company financials', 'Approve devices', 'Manage backups'].includes(p) && <Badge tone="amber" dot={false}>Sensitive · 2 founders</Badge>}</span>
      <Toggle label={p} checked={perms.has(p)} onChange={(v) => { const n = new Set(perms); if (v) n.add(p); else n.delete(p); setPerms(n); }} /></div>)}</div>)}
      <Button variant="primary" onClick={() => toast('Permission change saved — sensitive changes routed to approval')}>Save permissions</Button></>}
    {tab === 'Devices' && <ul className="list">{s.devices ? <li className="list-row"><ShieldCheck size={14} className="muted" /><span className="list-main"><b>{s.name.split(' ')[0]} — ThinkPad</b><small>Windows 11 · lease 22h left</small></span><Badge>approved</Badge><Button size="sm" variant="danger" onClick={() => toast('Device revoked')}>Revoke</Button></li> : <EmptyState title="No enrolled devices" body="The staff member enrolls a device at first sign-in." />}</ul>}
    {tab === 'Performance' && <><Props items={[['Target achieved', s.target ? Math.round((s.achieved / s.target) * 100) + '%' : 'n/a'], ['Revenue closed', money(s.achieved)], ['Tasks closed (Nov)', '23'], ['Avg. response time', '2h 10m'], ['Last review', 'Sep 2026 · Meets expectations']]} /><Button onClick={() => toast('Review form opened')}>Start performance review</Button></>}
  </>;
}

/* ───────────────────────── Attendance ───────────────────────── */
export function Attendance() {
  const me = useMember();
  const founder = isFounder(me.role);
  const [tab, setTab] = useState<'My attendance' | 'Team' | 'Leave' | 'Daily report'>(founder ? 'Team' : 'My attendance');
  const [inNow, setInNow] = useState(true);
  if (useIsLive()) return <div className="page"><PageHeader eyebrow="PEOPLE" title="Attendance" /><Card><EmptyState icon={Clock} title="Attendance isn’t connected to live data yet" body="Check-ins with device verification arrive with the offline sync release. The sample preview shows the planned screens." /></Card></div>;
  return <div className="page">
    <PageHeader eyebrow="PEOPLE" title="Attendance" subtitle="Offline check-ins are saved locally and marked pending verification until synced"
      actions={<Button variant={inNow ? 'secondary' : 'primary'} icon={inNow ? LogOut : LogIn} onClick={() => { setInNow(!inNow); toast(inNow ? 'Checked out' : 'Checked in · pending sync'); }}>{inNow ? 'Check out' : 'Check in'}</Button>} />
    <Tabs tabs={(founder ? ['Team', 'My attendance', 'Leave', 'Daily report'] : ['My attendance', 'Leave', 'Daily report']) as ('My attendance' | 'Team' | 'Leave' | 'Daily report')[]} value={tab} onChange={setTab} />
    {tab === 'My attendance' && <>
      <div className="kpis compact"><Kpi icon={Clock} label="Today" value={inNow ? 'In since 09:42' : 'Checked out'} /><Kpi label="This month" value="4 / 4 days" /><Kpi label="Avg. hours" value="8h 22m" /><Kpi label="Leave balance" value="9 days" /></div>
      <Card flush><DataTable rows={attendance.map((a) => ({ id: a.date, ...a }))} columns={[
        { key: 'd', header: 'Date', render: (a) => fmtDate(a.date) }, { key: 'i', header: 'Check-in', render: (a) => a.in }, { key: 'o', header: 'Check-out', render: (a) => a.out },
        { key: 'h', header: 'Hours', render: (a) => a.hours }, { key: 'm', header: 'Mode', render: (a) => <span className="row gap-6">{a.mode === 'Field visit' && <MapPin size={12} />}{a.mode}</span> },
        { key: 's', header: 'Status', render: (a) => <Badge>{a.status}</Badge> }, { key: 'v', header: 'Sync', render: (a) => a.verified ? <span className="muted">Verified</span> : <Badge tone="amber">Pending verification</Badge> },
      ]} /></Card>
    </>}
    {tab === 'Team' && <>
      <div className="kpis compact"><Kpi label="Present today" value="8 / 9" /><Kpi label="On leave" value="1" /><Kpi label="Late check-ins" value="1" /><Kpi label="Pending verification" value="1" /></div>
      <Card flush><DataTable rows={staff.filter((s) => s.status !== 'Invited')} columns={[
        { key: 'n', header: 'Employee', render: (s) => <span className="row gap-8"><Avatar name={s.name} />{s.name}</span> }, { key: 'd', header: 'Department', render: (s) => s.department },
        { key: 'i', header: 'Check-in', render: (s) => s.status === 'Active' ? '09:' + String(30 + (s.name.length % 25)).padStart(2, '0') : '—' },
        { key: 's', header: 'Status', render: (s) => <Badge>{s.status === 'Active' ? 'Present' : s.status === 'On leave' ? 'Leave' : s.status}</Badge> },
      ]} /></Card>
    </>}
    {tab === 'Leave' && <Card title="Leave requests" flush actions={<Button size="sm" icon={Plus} onClick={() => toast('Leave request submitted to your manager')}>Request leave</Button>}><DataTable rows={leaveRequests.filter((l) => founder || l.who === me.name).map((l, i) => ({ id: String(i), ...l }))} columns={[
      { key: 'w', header: 'Employee', render: (l) => l.who }, { key: 't', header: 'Type', render: (l) => l.type }, { key: 'f', header: 'From', render: (l) => fmtDate(l.from) }, { key: 'to', header: 'To', render: (l) => fmtDate(l.to) },
      { key: 'd', header: 'Days', render: (l) => l.days, align: 'right' }, { key: 's', header: 'Status', render: (l) => <Badge>{l.status}</Badge> },
      ...(founder ? [{ key: 'a', header: '', render: (l: (typeof leaveRequests)[number]) => l.status === 'Pending' ? <span className="row gap-4"><Button size="sm" icon={Check} onClick={() => toast('Leave approved')}>Approve</Button><Button size="sm" icon={X} aria-label="Reject" /></span> : null }] : []),
    ]} /></Card>}
    {tab === 'Daily report' && <Card title="Daily work report · 05 Dec 2026"><div className="form-grid">
      <Field label="What did you complete today?" wide><textarea className="input" rows={3} defaultValue="Called 6 leads, sent revised quotation to Spice Route, demo for Tandoor Express." /></Field>
      <Field label="Blockers" wide><textarea className="input" rows={2} placeholder="Anything slowing you down?" /></Field>
      <Field label="Plan for tomorrow" wide><textarea className="input" rows={2} /></Field></div><Button variant="primary" onClick={() => toast('Report saved · will sync when online')}>Submit report</Button></Card>}
  </div>;
}

/* ───────────────────────── Announcements ───────────────────────── */
export function Announcements() {
  const me = useMember();
  const founder = isFounder(me.role);
  const { rows: items, create, error } = useRecords<(typeof seedAnn)[number] & { rev?: number }>('announcements', seedAnn);
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState({ title: '', body: '', audience: 'Everyone' });
  return <div className="page narrow">
    <PageHeader eyebrow="PEOPLE" title="Announcements" subtitle="Company-wide and team updates" actions={founder && <Button variant="primary" icon={Megaphone} onClick={() => setCompose(true)}>New announcement</Button>} />
    {error && <p className="callout red">{error}</p>}
    {!items.length && <Card><EmptyState icon={Megaphone} title="No announcements yet" /></Card>}
    <div className="stack">{[...items].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((n) => <article key={n.id} className="card announcement">
      <header className="row gap-8"><Avatar name={n.author} size={28} /><div className="cell-main"><b>{n.author}</b><small>{fmtDate(n.date)} · {n.audience}</small></div>{n.pinned && <Badge tone="blue" dot={false}><Pin size={10} /> Pinned</Badge>}</header>
      <h3>{n.title}</h3><p>{n.body}</p>{founder && n.reads > 0 && <small className="muted">Read by {n.reads} people</small>}
    </article>)}</div>
    <Modal open={compose} onClose={() => setCompose(false)} title="New announcement" footer={<><Button onClick={() => setCompose(false)}>Cancel</Button><Button variant="primary" disabled={!draft.title.trim()} onClick={async () => { if (await create({ ...draft }, { author: me.name, date: new Date().toISOString().slice(0, 10), pinned: false, reads: 0 })) { setCompose(false); setDraft({ title: '', body: '', audience: 'Everyone' }); toast('Announcement published'); } }}>Publish</Button></>}>
      <div className="form-grid"><Field label="Title" wide><input className="input" autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
        <Field label="Audience"><Select value={draft.audience} onChange={(v) => setDraft({ ...draft, audience: v })} options={['Everyone', 'Founders', 'Sales', 'Engineering', 'Marketing', 'Operations']} /></Field>
        <Field label="Message" wide><textarea className="input" rows={5} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></Field></div>
    </Modal>
  </div>;
}

/* ───────────────────────── Approval center ───────────────────────── */
export function Approvals({ param }: { param?: string }) {
  const me = useMember();
  const founder = isFounder(me.role);
  const { rows: items, setRows, live, error } = useRecords<Approval & { requestedBy?: string | null }>('approvals', founder ? approvalsSeed : approvalsSeed.filter((a) => a.requester === me.name));
  const [tab, setTab] = useState('Pending');
  const [openId, setOpenId] = useState(param);
  const open = items.find((a) => a.id === openId);
  const setOpen = (a?: Approval) => setOpenId(a?.id);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = items.filter((a) => tab === 'All' || a.status === tab);
  const mine = (a: Approval & { requestedBy?: string | null }) => (a.requestedBy ? a.requestedBy === me.id : a.requester === me.name);
  async function decide(a: Approval, approve: boolean) {
    let next: Approval;
    if (live) {
      setBusy(true);
      try {
        const record = await workspace.decide<Approval>(a.id, approve ? 'approve' : 'reject', comment.trim() || undefined);
        next = { ...a, ...record, submitted: a.submitted, version: a.version, requester: a.requester };
        notifyChanged('approvals');
      } catch (e) { toast(errorMessage(e)); return; } finally { setBusy(false); }
    } else {
      const approvals = approve ? [...a.approvals, me.name] : a.approvals;
      next = { ...a, approvals, status: !approve ? 'Rejected' : approvals.length >= a.required ? 'Approved' : 'Pending' };
    }
    setRows((r) => r.map((x) => x.id === a.id ? next : x)); setComment('');
    toast(!approve ? 'Rejected with comment' : next.status === 'Approved' ? 'Approved — the request has been applied' : `Approval recorded (${next.approvals.length}/${a.required}) — waiting for another founder`);
  }
  return <div className="page">
    <PageHeader eyebrow="PEOPLE" title="Approval center" subtitle={founder ? 'Decisions are signed with your identity, timestamp and the document version' : 'Track requests you’ve submitted'}
      actions={!founder && !live && <Button variant="primary" icon={Plus} onClick={() => toast('Reimbursement request submitted')}>Request reimbursement</Button>} />
    {error && <p className="callout red">{error}</p>}
    {live && !founder && <p className="hint">Expenses you record under Finance and quotations above your discount limit appear here automatically.</p>}
    <Tabs tabs={['Pending', 'Approved', 'Rejected', 'All'].map((k) => ({ key: k, label: k, count: k === 'All' ? items.length : items.filter((a) => a.status === k).length }))} value={tab} onChange={setTab} />
    <Card flush><DataTable rows={rows} onRowClick={setOpen} selected={open?.id} empty={<EmptyState icon={Check} title="You’re all caught up" body="No requests in this view." />} columns={[
      { key: 't', header: 'Request', render: (a) => <span className="cell-main"><b>{a.title}</b><small>{a.type}</small></span> },
      { key: 'r', header: 'Requested by', render: (a) => <span className="row gap-6"><Avatar name={a.requester} size={18} />{a.requester}</span> },
      { key: 'a', header: 'Amount', render: (a) => a.amount !== undefined ? money(a.amount) : '—', align: 'right' },
      { key: 'p', header: 'Approvals', render: (a) => <span className="num">{a.approvals.length}/{a.required}</span>, align: 'center' },
      { key: 'w', header: 'Submitted', render: (a) => <span className="muted">{a.submitted}</span> },
      { key: 's', header: 'Status', render: (a) => <Badge>{a.status}</Badge> },
    ]} /></Card>
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open?.type}>
      {open && <>
        <h3 className="mb-12">{open.title}</h3>
        <p className="callout">{open.detail}</p>
        <Props items={[['Requested by', open.requester], ['Amount', open.amount !== undefined ? money(open.amount, true) : '—'],  ...(live ? [] : [['Document version', open.version] as [string, string]]), ['Rule', open.required > 1 ? `${open.required} founders must approve` : 'Any one founder'], ['Submitted', open.submitted], ['Status', <Badge key="s">{open.status}</Badge>]]} />
        <h4>Decision trail</h4>
        <ul className="timeline">{open.approvals.map((n) => <li key={n}><b>{n}</b><p>Approved</p><small>Signed · {open.version}</small></li>)}{!open.approvals.length && <li><p className="muted">No decisions yet.</p></li>}</ul>
        {founder && open.status === 'Pending' && <>
          {open.approvals.includes(me.name) ? <p className="callout green">You’ve approved. Waiting for {open.required - open.approvals.length} more founder(s).</p> : mine(open) ? <p className="callout amber">You can’t approve your own request.</p> : <>
            <textarea className="input" rows={2} placeholder="Comment (required to reject)" value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="row gap-8 mt-12"><Button variant="primary" icon={Check} disabled={busy} onClick={() => void decide(open, true)}>Approve</Button><Button variant="danger" icon={X} disabled={busy || !comment.trim()} onClick={() => void decide(open, false)}>Reject</Button></div>
          </>}
        </>}
      </>}
    </Drawer>
  </div>;
}

/* ───────────────────────── Marketing analytics ───────────────────────── */
export function Marketing() {
  const me = useMember();
  const [range, setRange] = useState<'30d' | '90d' | 'fy'>('90d');
  const live = useIsLive();
  return live ? <LiveMarketing canWrite={['CEO', 'CMO'].includes(me.role)} /> : <PreviewMarketing range={range} setRange={setRange} />;
}

type Campaign = (typeof seedCampaigns)[number] & { id: string; rev?: number };
function LiveMarketing({ canWrite }: { canWrite: boolean }) {
  const { rows, create, update, error } = useRecords<Campaign>('campaigns', []);
  const dashboard = useWorkspaceCall(() => workspace.dashboard());
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: '', channel: 'Meta Ads', budget: '', status: 'Draft' });
  const [edit, setEdit] = useState<Campaign>();
  const [metrics, setMetrics] = useState({ spend: '', leads: '', conv: '' });
  const spend = rows.reduce((a, c) => a + c.spend, 0), leads = rows.reduce((a, c) => a + c.leads, 0), conv = rows.reduce((a, c) => a + c.conv, 0);
  const sources = dashboard.data?.leads?.bySource ?? [];
  return <div className="page">
    <PageHeader eyebrow="GROWTH" title="Marketing analytics" subtitle="Campaign results are entered by the marketing team · lead sources come from the CRM"
      actions={canWrite && <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>New campaign</Button>} />
    {error && <p className="callout red">{error}</p>}
    <div className="kpis"><Kpi label="Campaign leads" value={leads} /><Kpi label="Spend" value={moneyShort(spend)} /><Kpi label="Cost per lead" value={leads ? money(Math.round(spend / leads)) : '—'} /><Kpi label="Conversions" value={conv} /><Kpi label="CRM leads open" value={dashboard.data?.leads?.open ?? '—'} /></div>
    <div className="grid g-2">
      <Card title="Lead sources (CRM)">{sources.length ? <Donut data={sources} /> : <EmptyState title="No leads yet" />}</Card>
      <Card title="Connected ad accounts"><EmptyState title="No ad accounts connected" body="Meta and Google Ads imports need OAuth apps configured on the API server. Until then, update campaign results here." /></Card>
    </div>
    <Card title="Campaigns" flush><DataTable rows={rows} onRowClick={canWrite ? (c) => { setEdit(c); setMetrics({ spend: String(c.spend / 100), leads: String(c.leads), conv: String(c.conv) }); } : undefined} empty={<EmptyState title="No campaigns yet" />} columns={[
      { key: 'n', header: 'Campaign', render: (c) => <span className="cell-main"><b>{c.name}</b><small>{c.channel}</small></span> }, { key: 's', header: 'Status', render: (c) => <Badge>{c.status}</Badge> },
      { key: 'b', header: 'Budget', render: (c) => c.budget ? money(c.budget) : '—', align: 'right' }, { key: 'sp', header: 'Spend', render: (c) => c.spend ? money(c.spend) : '—', align: 'right' },
      { key: 'l', header: 'Leads', render: (c) => c.leads, align: 'right', sort: (c) => c.leads }, { key: 'cpl', header: 'CPL', render: (c) => c.cpl ? money(c.cpl) : '—', align: 'right' }, { key: 'cv', header: 'Customers', render: (c) => c.conv, align: 'right' },
    ]} /></Card>
    <Modal open={adding} onClose={() => setAdding(false)} title="New campaign" footer={<><Button onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" disabled={!f.name.trim()} onClick={async () => { if (await create({ name: f.name.trim(), channel: f.channel, budget: toPaise(f.budget), status: f.status })) { setAdding(false); setF({ ...f, name: '', budget: '' }); toast('Campaign added'); } }}>Add campaign</Button></>}>
      <div className="form-grid"><Field label="Name" wide><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Channel"><Select value={f.channel} onChange={(v) => setF({ ...f, channel: v })} options={['Meta Ads', 'Google Ads', 'Instagram', 'LinkedIn', 'Organic', 'Email', 'Offline']} /></Field>
        <Field label="Status"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={['Draft', 'Scheduled', 'Active', 'Paused', 'Ended']} /></Field>
        <Field label="Budget (₹)"><input className="input num" inputMode="decimal" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} /></Field></div>
    </Modal>
    <Modal open={!!edit} onClose={() => setEdit(undefined)} title={'Update results · ' + (edit?.name ?? '')} footer={<><Button onClick={() => setEdit(undefined)}>Cancel</Button><Button variant="primary" onClick={async () => { if (edit && await update(edit, { spend: toPaise(metrics.spend), leads: Number(metrics.leads) || 0, conv: Number(metrics.conv) || 0 })) { setEdit(undefined); toast('Campaign updated'); } }}>Save</Button></>}>
      <div className="form-grid"><Field label="Spend to date (₹)"><input className="input num" value={metrics.spend} onChange={(e) => setMetrics({ ...metrics, spend: e.target.value })} /></Field>
        <Field label="Leads"><input className="input num" value={metrics.leads} onChange={(e) => setMetrics({ ...metrics, leads: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Customers"><input className="input num" value={metrics.conv} onChange={(e) => setMetrics({ ...metrics, conv: e.target.value.replace(/\D/g, '') })} /></Field></div>
    </Modal>
  </div>;
}

function PreviewMarketing({ range, setRange }: { range: '30d' | '90d' | 'fy'; setRange: (r: '30d' | '90d' | 'fy') => void }) {
  const campaigns = seedCampaigns;
  return <div className="page">
    <PageHeader eyebrow="GROWTH" title="Marketing analytics" subtitle="Campaigns, channels and conversion" actions={<Segmented options={[{ key: '30d', label: '30 days' }, { key: '90d', label: '90 days' }, { key: 'fy', label: 'FY' }]} value={range} onChange={setRange} />} />
    <div className="kpis"><Kpi label="Leads" value="177" delta={18} /><Kpi label="Spend" value={moneyShort(75_500_00)} /><Kpi label="Cost per lead" value="₹426" delta={-7} invert /><Kpi label="Conversions" value="26" delta={9} /><Kpi label="ROAS" value="4.1×" /><Kpi label="Organic sessions" value="12.4k" delta={22} /></div>
    <div className="grid g-3-1">
      <Card title="Leads by week"><TrendChart data={revenueSeries.map((r, i) => ({ month: r.month, meta: 10 + (i * 7) % 23, google: 8 + (i * 5) % 17, organic: 12 + i * 2 }))} x="month" fmt="number" series={[{ key: 'meta', label: 'Meta' }, { key: 'google', label: 'Google' }, { key: 'organic', label: 'Organic' }]} /></Card>
      <Card title="Source mix"><Donut data={leadSources} /></Card>
    </div>
    <div className="grid g-2">
      <Card title="Conversion funnel"><Bars horizontal data={[{ s: 'Impressions (k)', v: 412 }, { s: 'Clicks (×10)', v: 286 }, { s: 'Leads', v: 177 }, { s: 'Meetings', v: 64 }, { s: 'Customers', v: 26 }]} x="s" series={[{ key: 'v', label: 'Count' }]} height={220} /></Card>
      <Card title="Connected accounts" flush><ul className="list">
        <li className="list-row"><span className="list-main"><b>Meta Business · AscelStack</b><small>Ads + Instagram insights</small></span><Badge>Active</Badge></li>
        <li className="list-row"><span className="list-main"><b>Google Ads</b><small>Last import 2h ago</small></span><Badge>Active</Badge></li>
        <li className="list-row"><span className="list-main"><b>Google Search Console</b><small>Token expired</small></span><Badge tone="red">Failed</Badge></li>
      </ul><div className="pad"><ErrorState title="Search Console sync failed" body="Reconnect to resume organic analytics. Cached data from 28 Nov is shown." action={<Button size="sm" onClick={() => toast('Opening Google consent in your browser')}>Reconnect</Button>} /></div></Card>
    </div>
    <Card title="Campaign performance" flush><DataTable rows={campaigns.map((c) => ({ id: c.name, ...c }))} columns={[
      { key: 'n', header: 'Campaign', render: (c) => <span className="cell-main"><b>{c.name}</b><small>{c.channel}</small></span> }, { key: 's', header: 'Status', render: (c) => <Badge>{c.status}</Badge> },
      { key: 'b', header: 'Budget', render: (c) => c.budget ? money(c.budget) : '—', align: 'right' }, { key: 'sp', header: 'Spend', render: (c) => c.spend ? money(c.spend) : '—', align: 'right' },
      { key: 'l', header: 'Leads', render: (c) => c.leads, align: 'right', sort: (c) => c.leads }, { key: 'cpl', header: 'CPL', render: (c) => c.cpl ? money(c.cpl) : '—', align: 'right' }, { key: 'cv', header: 'Customers', render: (c) => c.conv, align: 'right' },
    ]} /></Card>
    <Card title="Content calendar" flush><ul className={cx('list')}>{contentCalendar.map((c) => <li key={c.title} className="list-row"><span className="time-chip">{c.day}</span><span className="list-main"><b>{c.title}</b><small>{c.channel} · {c.owner}</small></span><Badge>{c.status}</Badge></li>)}</ul></Card>
  </div>;
}
