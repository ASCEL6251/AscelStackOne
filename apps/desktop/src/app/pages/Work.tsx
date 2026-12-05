import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Cloud, Columns3, FileText, FolderOpen, GanttChart, LayoutList, Link2, Lock, Plus, RefreshCw, Upload, UserPlus } from 'lucide-react';
import { errorMessage, liveApi, type Assignment, type Project as LiveProject } from '../../liveApi';
import { customers as seedCustomers, documents, projects as seedProjects, tasks as seedTasks, type Customer, type Project, type Task } from '../data';
import { toPaise, useRecords, workspace, type WorkspaceMember } from '../workspace';
import { fmtDate, money } from '../format';
import { useIsLive, useMember, useSession } from '../session';
import { isFounder } from '../store';
import { Avatar, AvatarStack, Badge, Button, Card, DataTable, Drawer, EmptyState, ErrorState, Field, Kpi, Modal, PageHeader, Progress, Props, SearchInput, Segmented, Select, Skeleton, Tabs, Toolbar, cx, toast } from '../ui';

/* ───────────────────────── Projects ───────────────────────── */
type LiveTask = Task & { number?: string; projectId?: string | null; assigneeId?: string | null; rev?: number };
export function Projects({ param }: { param?: string }) {
  const me = useMember();
  const founder = isFounder(me.role);
  const projects = useRecords<Project & { rev?: number; customerId?: string | null }>('projects', founder ? seedProjects : seedProjects.filter((p) => p.team.includes(me.name) || p.lead === me.name));
  const allTasks = useRecords<LiveTask>('tasks', seedTasks).rows;
  const customers = useRecords<Customer>('customers', seedCustomers).rows;
  const mine = projects.rows;
  const canWrite = ['CEO', 'CTO', 'COO'].includes(me.role);
  const [assign, setAssign] = useState<Project>();
  const [form, setForm] = useState({ name: '', department: 'Engineering', customerId: '', due: '', budget: '' });
  const createProject = async () => {
    if (!form.name.trim()) return toast('Enter a project name');
    const saved = await projects.create({ name: form.name.trim(), department: form.department, customerId: form.customerId || null, due: form.due || null, budget: toPaise(form.budget), status: 'Planning', priority: 'Medium' },
      { customer: customers.find((c) => c.id === form.customerId)?.name ?? '—', lead: me.name, team: [], progress: 0, cost: 0, due: form.due || '—' } as Partial<Project>);
    if (saved) { setCreating(false); setForm({ name: '', department: 'Engineering', customerId: '', due: '', budget: '' }); toast('Project created'); }
  };
  const [view, setView] = useState<'list' | 'timeline' | 'calendar'>('list');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(param && param !== 'new' ? param : undefined);
  const open = mine.find((p) => p.id === openId);
  const setOpen = (p?: Project) => setOpenId(p?.id);
  const [creating, setCreating] = useState(param === 'new');
  const rows = mine.filter((p) => !q || (p.name + p.customer).toLowerCase().includes(q.toLowerCase()));
  return <div className="page page-wide">
    <PageHeader eyebrow="WORK" title={founder ? 'Projects & tasks' : 'My projects'} subtitle={`${rows.length} projects · ${allTasks.filter((t) => t.status !== 'Done').length} open tasks`}
      actions={<>{projects.live && <Button icon={RefreshCw} onClick={() => void projects.reload()} disabled={projects.loading}>Refresh</Button>}{canWrite && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New project</Button>}</>} />
    <div className="kpis compact">
      <Kpi label="In delivery" value={mine.filter((p) => p.status === 'In progress').length} /><Kpi label="At risk" value={mine.filter((p) => p.status === 'At risk').length} />
      <Kpi label="Delivered" value={mine.filter((p) => p.status === 'Delivered').length} /><Kpi label="Avg. margin" value={(() => { const b = mine.filter((p) => p.budget > 0); return b.length ? Math.round(b.reduce((a, p) => a + (p.budget - p.cost) / p.budget, 0) / b.length * 100) + '%' : '—'; })()} />
    </div>
    {projects.error && <ErrorState title="Couldn’t load projects" body={projects.error} action={<Button onClick={() => void projects.reload()}>Retry</Button>} />}
    {projects.loading && !mine.length && <Skeleton rows={5} />}
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search projects…" /><div className="spacer" />
      <Segmented options={[{ key: 'list', label: 'List', icon: LayoutList }, { key: 'timeline', label: 'Timeline', icon: GanttChart }, { key: 'calendar', label: 'Calendar', icon: CalendarDays }]} value={view} onChange={setView} /></Toolbar>
    {view === 'list' && <Card flush><DataTable rows={rows} onRowClick={setOpen} selected={open?.id} empty={<EmptyState title="No projects assigned" body="Projects you’re added to appear here." />} columns={[
      { key: 'n', header: 'Project', render: (p) => <span className="cell-main"><b>{p.name}</b><small>{p.id} · {p.customer}</small></span>, sort: (p) => p.name },
      { key: 'd', header: 'Dept.', render: (p) => <span className="muted">{p.department}</span> },
      { key: 't', header: 'Team', render: (p) => <AvatarStack names={[p.lead, ...p.team]} /> },
      { key: 'pr', header: 'Priority', render: (p) => <Badge>{p.priority}</Badge> },
      { key: 'p', header: 'Progress', render: (p) => <span className="row gap-6"><Progress value={p.progress} /><small className="num">{p.progress}%</small></span>, sort: (p) => p.progress, width: 150 },
      { key: 's', header: 'Status', render: (p) => <Badge>{p.status}</Badge> },
      ...(founder ? [{ key: 'm', header: 'Margin', render: (p: Project) => p.budget ? Math.round(((p.budget - p.cost) / p.budget) * 100) + '%' : '—', align: 'right' as const, sort: (p: Project) => p.budget ? (p.budget - p.cost) / p.budget : 0 }] : []),
      { key: 'due', header: 'Due', render: (p) => p.due === '—' ? '—' : fmtDate(p.due), align: 'right', sort: (p) => p.due },
    ]} /></Card>}
    {view === 'timeline' && <Card title="December – January" flush><div className="timeline-grid">
      <div className="tl-head"><span />{Array.from({ length: 8 }, (_, i) => <span key={i}>Week {49 + i > 52 ? 49 + i - 52 : 49 + i}</span>)}</div>
      {rows.map((p, i) => <div key={p.id} className="tl-row" onClick={() => setOpen(p)}><span className="cell-main"><b>{p.name}</b><small>{p.lead}</small></span>
        <div className="tl-track"><i className={'tl-bar tone-' + (p.status === 'At risk' ? 'amber' : p.status === 'Delivered' ? 'green' : 'accent')} style={{ left: (i * 7) % 30 + '%', width: 20 + (p.progress % 40) + '%' }}>{p.progress}%</i></div></div>)}
    </div></Card>}
    {view === 'calendar' && <Card title="December 2026"><div className="calendar">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <b key={d}>{d}</b>)}
      {Array.from({ length: 35 }, (_, i) => { const day = i - 0; const date = `2026-12-${String(day).padStart(2, '0')}`; const due = [...mine.filter((p) => p.due === date).map((p) => p.name), ...allTasks.filter((t) => t.due === date).map((t) => t.number ?? t.id)];
        return <div key={i} className={cx('cal-cell', (day < 1 || day > 31) && 'out', day === 5 && 'today')}><span>{day >= 1 && day <= 31 ? day : ''}</span>{due.slice(0, 3).map((x) => <i key={x}>{x}</i>)}</div>; })}
    </div></Card>}
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open?.name} actions={projects.live && canWrite && open ? <Button size="sm" icon={UserPlus} onClick={() => setAssign(open)}>Manage staff</Button> : undefined}>
      {open && <ProjectDetail p={open} founder={founder} tasks={allTasks.filter((t) => (t.projectId ? t.projectId === open.id : t.project === open.name))}
        onStatus={projects.live && canWrite ? async (status) => { if (await projects.update(open, { status })) toast('Project moved to ' + status); } : undefined} />}
    </Drawer>
    <Modal open={!!assign} onClose={() => { setAssign(undefined); void projects.reload(); }} title={'Staff on ' + (assign?.name ?? '')}>{assign && <LiveAssignments project={assign as unknown as LiveProject} />}</Modal>
    <Modal open={creating} onClose={() => setCreating(false)} title="New project" footer={<><Button onClick={() => setCreating(false)}>Cancel</Button><Button variant="primary" disabled={!form.name.trim()} onClick={() => void createProject()}>Create project</Button></>}>
      <div className="form-grid"><Field label="Name" wide><input className="input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Customer"><Select value={form.customerId} onChange={(v) => setForm({ ...form, customerId: v })} options={[{ value: '', label: 'Internal project' }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} /></Field>
        <Field label="Department"><Select value={form.department} onChange={(v) => setForm({ ...form, department: v })} options={['Engineering', 'Operations', 'Marketing', 'Sales', 'Finance']} /></Field><Field label="Customer delivery date"><input className="input" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field><Field label="Budget (₹)"><input className="input" inputMode="decimal" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></Field></div>
    </Modal>
  </div>;
}

function ProjectDetail({ p, founder, tasks, onStatus }: { p: Project; founder: boolean; tasks: LiveTask[]; onStatus?: (s: Project['status']) => void }) {
  const [tab, setTab] = useState<'Overview' | 'Tasks' | 'Costs'>('Overview');
  return <>
    <div className="row gap-8 mb-12"><Badge>{p.status}</Badge><Badge>{p.priority}</Badge></div>
    <Tabs tabs={founder ? ['Overview', 'Tasks', 'Costs'] as const : ['Overview', 'Tasks'] as const} value={tab} onChange={setTab} />
    {tab === 'Overview' && <><Props items={[['Customer', p.customer], ['Department', p.department], ['Lead', p.lead], ['Team', p.team.join(', ') || '—'], ['Delivery date', p.due === '—' ? '—' : fmtDate(p.due)], ['Progress', p.progress + '%']]} />
      {onStatus && <Field label="Status"><Select value={p.status} onChange={(v) => onStatus(v as Project['status'])} options={['Planning', 'In progress', 'At risk', 'Review', 'Delivered']} /></Field>}
      <h4>Milestones</h4><ul className="timeline">{['Discovery & scope sign-off', 'Build', 'UAT with customer', 'Go-live'].map((m, i) => <li key={m}><b>{m}</b><small>{i * 25 < p.progress ? 'Complete' : 'Upcoming'}</small></li>)}</ul></>}
    {tab === 'Tasks' && <ul className="list">{tasks.map((t) => <li key={t.id} className="list-row"><code>{t.number ?? t.id}</code><span className="list-main"><b>{t.title}</b><small>{t.assignee} · {t.estimate}h{t.blockedBy && ' · blocked by ' + t.blockedBy}</small></span><Badge>{t.status}</Badge></li>)}</ul>}
    {tab === 'Costs' && <dl className="pl"><div><dt>Budget</dt><dd>{money(p.budget)}</dd></div><div><dt>Cost to date</dt><dd>{money(p.cost)}</dd></div><div className="strong"><dt>Projected profit</dt><dd>{money(p.budget - p.cost)}</dd></div></dl>}
  </>;
}

function LiveAssignments({ project }: { project: LiveProject }) {
  const [list, setList] = useState<Assignment[]>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { liveApi.assignments(project.id).then((r) => setList(r.assignments)).catch((e) => setError(errorMessage(e))); }, [project.id]);
  return <>
    <form className="row gap-8" onSubmit={async (e) => { e.preventDefault(); try { const { assignment } = await liveApi.assign(project.id, email.trim()); setList((l) => l.some((x) => x.id === assignment.id) ? l : [...l, assignment]); setEmail(''); } catch (err) { setError(errorMessage(err)); } }}>
      <input className="input" type="email" required placeholder="staff@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Button variant="primary" type="submit">Assign</Button>
    </form>
    {error && <p className="callout red">{error}</p>}
    <ul className="list">{list.map((a) => <li key={a.id} className="list-row"><Avatar name={a.name} /><span className="list-main"><b>{a.name}</b><small>{a.email}{!a.active && ' · inactive'}</small></span>
      <Button size="sm" onClick={async () => { try { await liveApi.unassign(project.id, a.id); setList((l) => l.filter((x) => x.id !== a.id)); } catch (e) { setError(errorMessage(e)); } }}>Remove</Button></li>)}</ul>
    {!list.length && <p className="muted">No staff assigned yet.</p>}
  </>;
}

/* ───────────────────────── Kanban ───────────────────────── */
const cols: Task['status'][] = ['Backlog', 'To do', 'In progress', 'In review', 'Done'];

export function Kanban() {
  const me = useMember();
  const founder = isFounder(me.role);
  const { rows: tasks, create, update, live, error } = useRecords<LiveTask>('tasks', founder ? seedTasks : seedTasks.filter((t) => t.assignee === me.name));
  const projects = useRecords<Project>('projects', seedProjects).rows;
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  useEffect(() => { if (live) workspace.members().then(setMembers).catch(() => undefined); }, [live]);
  const [drag, setDrag] = useState<string | null>(null);
  const [project, setProject] = useState('All projects');
  const [openId, setOpenId] = useState<string>();
  const open = tasks.find((t) => t.id === openId);
  const setOpen = (t?: Task) => setOpenId(t?.id);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: '', projectId: '', assigneeId: '', priority: 'Medium', due: '', label: '', estimate: '1' });
  const rows = tasks.filter((t) => project === 'All projects' || t.project === project);
  const move = async (id: string, status: Task['status']) => { const t = tasks.find((x) => x.id === id); if (t && t.status !== status) await update(t, { status }); };
  const addTask = async () => {
    if (!form.title.trim()) return toast('Enter a task title');
    const assigneeId = founder ? form.assigneeId || null : me.id;
    const saved = await create({ title: form.title.trim(), projectId: form.projectId || null, assigneeId, priority: form.priority, due: form.due || null, label: form.label || null, estimate: Number(form.estimate) || 0, status: 'To do' },
      { project: projects.find((p) => p.id === form.projectId)?.name ?? '—', assignee: members.find((m) => m.id === assigneeId)?.name ?? me.name, due: form.due || '—', label: form.label, estimate: Number(form.estimate) || 0 } as Partial<LiveTask>);
    if (saved) { setAdding(false); setForm({ ...form, title: '' }); setOpen(saved); }
  };
  return <div className="page page-wide">
    <PageHeader eyebrow="WORK" title="Kanban board" subtitle="Drag cards between columns · changes save locally then sync" actions={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>New task</Button>} />
    {error && <p className="callout red">{error}</p>}
    <Toolbar><Select value={project} onChange={setProject} options={['All projects', ...new Set(tasks.map((t) => t.project))]} /><span className="muted">{rows.length} tasks</span></Toolbar>
    <div className="board">{cols.map((c) => {
      const items = rows.filter((t) => t.status === c);
      return <div key={c} className={cx('board-col', drag && 'droppable')} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) void move(drag, c); setDrag(null); }}>
        <header><span className={'stage-dot s-' + cols.indexOf(c) * 2} />{c}<span className="muted">{items.length}</span></header>
        {items.map((t) => <article key={t.id} className="board-card" draggable onDragStart={() => setDrag(t.id)} onDragEnd={() => setDrag(null)} onClick={() => setOpen(t)} tabIndex={0}>
          <div className="row between"><code>{t.number ?? t.id}</code><Badge>{t.priority}</Badge></div>
          <b>{t.title}</b><small>{t.project}</small>
          <div className="row between"><span className="chip">{t.label}</span><span className="row gap-6"><small className="muted">{t.due === '—' ? '' : fmtDate(t.due)}</small><Avatar name={t.assignee} size={18} /></span></div>
          {t.blockedBy && <small className="text-amber">Blocked by {t.blockedBy}</small>}
        </article>)}
        {!items.length && <p className="col-empty">No tasks</p>}
      </div>;
    })}</div>
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={(open?.number ?? open?.id) + ' · ' + open?.title}>
      {open && <><Props items={[['Project', open.project], ['Assignee', open.assignee], ['Priority', open.priority], ['Due', open.due === '—' ? '—' : fmtDate(open.due)], ['Estimate', open.estimate + 'h'], ['Depends on', open.blockedBy ?? '—']]} />
        <Field label="Status"><Select value={open.status} onChange={(v) => void move(open.id, v as Task['status'])} options={cols} /></Field>
        {!live && <><h4>Comments</h4><ul className="timeline"><li><b>Arjun Nair</b><p>Sandbox credentials received. Starting integration.</p><small>Today 11:02</small></li></ul>
        <textarea className="input" rows={2} placeholder="Add a comment…" /><div className="row gap-8 mt-12"><Button icon={Upload}>Attach</Button><Button onClick={() => toast('Timer started')}>Start timer</Button></div></>}</>}
    </Drawer>
    <Modal open={adding} onClose={() => setAdding(false)} title="New task" footer={<><Button onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" disabled={!form.title.trim()} onClick={() => void addTask()}>Create task</Button></>}>
      <div className="form-grid">
        <Field label="Title" wide><input className="input" autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Project"><Select value={form.projectId} onChange={(v) => setForm({ ...form, projectId: v })} options={[{ value: '', label: 'No project' }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} /></Field>
        {founder && <Field label="Assignee"><Select value={form.assigneeId} onChange={(v) => setForm({ ...form, assigneeId: v })} options={[{ value: '', label: 'Unassigned' }, ...members.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }))]} /></Field>}
        <Field label="Priority"><Select value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} options={['Urgent', 'High', 'Medium', 'Low']} /></Field>
        <Field label="Due"><input className="input" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
        <Field label="Label"><input className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></Field>
        <Field label="Estimate (hours)"><input className="input num" inputMode="numeric" value={form.estimate} onChange={(e) => setForm({ ...form, estimate: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
    </Modal>
  </div>;
}

/* ───────────────────────── Documents ───────────────────────── */
export function Documents() {
  const me = useMember();
  const founder = isFounder(me.role);
  const [q, setQ] = useState('');
  const [type, setType] = useState('All');
  const visible = founder ? documents : documents.filter((d) => d.owner === me.name || d.linked === me.name || ['Quotation', 'Brand asset'].includes(d.type));
  const rows = visible.filter((d) => (type === 'All' || d.type === type) && (!q || d.name.toLowerCase().includes(q.toLowerCase())));
  return <div className="page">
    <PageHeader eyebrow="WORK" title="Documents" subtitle="Issued documents are locked and versioned" actions={<Button variant="primary" icon={Upload} onClick={() => toast('Choose a file — opened via secure native picker')}>Upload</Button>} />
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search documents…" /><Segmented options={['All', 'Quotation', 'Agreement', 'Invoice', 'Payslip', 'Report'].map((k) => ({ key: k, label: k }))} value={type} onChange={setType} /></Toolbar>
    <Card flush><DataTable rows={rows} empty={<EmptyState icon={FolderOpen} title="No documents" body="Upload a file or change the filter." />} columns={[
      { key: 'n', header: 'Name', render: (d) => <span className="row gap-8"><FileText size={15} className="muted" /><b>{d.name}</b>{d.locked && <Lock size={11} className="muted" />}</span>, sort: (d) => d.name },
      { key: 't', header: 'Type', render: (d) => <span className="chip">{d.type}</span> },
      { key: 'l', header: 'Linked to', render: (d) => d.linked === '—' ? '—' : <span className="row gap-6"><Link2 size={12} className="muted" />{d.linked}</span> },
      { key: 'o', header: 'Owner', render: (d) => d.owner },
      { key: 's', header: 'Size', render: (d) => d.size, align: 'right' },
      { key: 'u', header: 'Updated', render: (d) => fmtDate(d.updated), sort: (d) => d.updated, align: 'right' },
    ]} /></Card>
  </div>;
}
