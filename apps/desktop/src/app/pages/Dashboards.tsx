import { createContext, useContext, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowUpRight, BadgeIndianRupee, Briefcase, CalendarClock, CheckCheck, Clock, Contact, Download, FilePlus2, GitBranch,
  Eye, LogIn, Megaphone, Rocket, Server, Target, TrendingUp, UserRoundCheck, Users, Wallet,
} from 'lucide-react';
import { Bars, Donut, Spark, TrendChart } from '../charts';
import {
  activity, announcements, approvalsSeed, bugs, campaigns, contentCalendar, customers, deployments, expenses, invoices, leadSources, leads,
  okrs, projects, quotations, revenueSeries, stages, staff, tasks,
} from '../data';
import { fmtDate, money, moneyShort } from '../format';
import { useIsLive, useMember } from '../session';
import { useRecords, useWorkspaceCall, workspace } from '../workspace';
import { useNav } from '../store';
import { Avatar, AvatarStack, Badge, Button, Card, DataTable, EmptyState, Kpi, PageHeader, Progress, Segmented, Skeleton, Tabs, toast } from '../ui';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
type Period = 'month' | 'quarter' | 'year';
const periods = [{ key: 'month', label: 'Month' }, { key: 'quarter', label: 'Quarter' }, { key: 'year', label: 'Year' }] as const;
const slice = (p: Period) => p === 'month' ? revenueSeries.slice(-6) : p === 'quarter' ? revenueSeries.slice(-9) : revenueSeries;

const pipelineByStage = stages.map((s) => ({ stage: s.replace('Meeting Scheduled', 'Meeting').replace('Quotation Sent', 'Quoted').replace('Agreement Signed', 'Signed').replace('Payment Received', 'Paid'), count: leads.filter((l) => l.stage === s).length, value: leads.filter((l) => l.stage === s).reduce((a, l) => a + l.value, 0) }));
const pipelineValue = leads.filter((l) => l.stage !== 'Lost' && l.stage !== 'Converted').reduce((a, l) => a + l.value, 0);
const outstanding = invoices.reduce((a, i) => a + (i.amount - i.paid), 0);
const pendingApprovals = approvalsSeed.filter((a) => a.status === 'Pending');

/** Founder dashboards: each founder owns one (their role); the others are view-only for them. */
const founderRoles = ['CEO', 'CTO', 'CFO', 'COO', 'CMO'] as const;
type FounderRole = (typeof founderRoles)[number];
const ReadOnly = createContext(false);
const useReadOnly = () => useContext(ReadOnly);

function DashScope({ role }: { role: FounderRole }) {
  const me = useMember();
  return me.role === role
    ? <div className="dash-scope own" role="note"><UserRoundCheck size={16} /><span><b>Your dashboard.</b> You are the {role} in AscelStack One — this view is assigned to you.</span></div>
    : <div className="dash-scope ro" role="note"><Eye size={16} /><span><b>Read-only.</b> This is the {role}’s dashboard. You can view and export it; only the {role} works from it.</span></div>;
}

function ApprovalsMini() {
  const go = useNav((s) => s.go);
  const ro = useReadOnly();
  return <Card title="Pending approvals" subtitle={`${pendingApprovals.length} waiting on founders`} actions={ro ? undefined : <Button size="sm" variant="ghost" onClick={() => go('approvals')}>Open center <ArrowUpRight size={12} /></Button>} flush>
    <ul className="list">{pendingApprovals.slice(0, 4).map((a) => <li key={a.id} className={ro ? 'list-row' : 'list-row clickable'} onClick={ro ? undefined : () => go('approvals', a.id)}>
      <span className="list-main"><b>{a.title}</b><small>{a.type} · {a.requester}</small></span>
      {a.amount !== undefined && <span className="num">{money(a.amount)}</span>}
      <Badge tone="amber">{a.approvals.length}/{a.required}</Badge>
    </li>)}</ul>
  </Card>;
}

function ActivityFeed() {
  return <Card title="Recent activity" flush>
    <ul className="feed">{activity.map((a, i) => <li key={i}><Avatar name={a.who} size={22} /><p><b>{a.who}</b> {a.what}</p><small>{a.when}</small></li>)}</ul>
  </Card>;
}

function AnnouncementsMini() {
  const go = useNav((s) => s.go);
  return <Card title="Announcements" actions={<Button size="sm" variant="ghost" onClick={() => go('announcements')}>All</Button>} flush>
    <ul className="list">{announcements.slice(0, 3).map((n) => <li key={n.id} className="list-row clickable" onClick={() => go('announcements')}>
      <span className="list-main"><b>{n.pinned && '📌 '}{n.title}</b><small>{n.author} · {fmtDate(n.date)}</small></span>
    </li>)}</ul>
  </Card>;
}

function Targets() {
  return <Card title="Growth targets · FY 2026–27">
    <div className="targets">{okrs.map((o) => {
      const pct = Math.round((o.current / o.target) * 100);
      const isMoney = o.target > 1_000_000;
      return <div key={o.name} className="target">
        <div className="row between"><span>{o.name}</span><span className="muted num">{isMoney ? moneyShort(o.current) : o.current} / {isMoney ? moneyShort(o.target) : o.target}</span></div>
        <Progress value={pct} /><small className="muted">{pct}% of target</small>
      </div>;
    })}</div>
  </Card>;
}

const meetings = [
  { time: '10:30', title: 'Heritage Hotels — discovery call', who: ['Aarav Mehta', 'Anika Rao'], where: 'Google Meet' },
  { time: '13:00', title: 'Weekly founders sync', who: ['Aarav Mehta', 'Diya Shah', 'Rohan Iyer', 'Anika Rao', 'Kabir Sen'], where: 'Board room' },
  { time: '16:15', title: 'Vertex sprint review', who: ['Diya Shah', 'Arjun Nair'], where: 'Zoom' },
];

function Meetings() {
  return <Card title="Today’s meetings" subtitle="Synced from Google Calendar" flush>
    <ul className="list">{meetings.map((m) => <li key={m.time} className="list-row"><span className="time-chip">{m.time}</span><span className="list-main"><b>{m.title}</b><small>{m.where}</small></span><AvatarStack names={m.who} /></li>)}</ul>
  </Card>;
}

/* ───────────────────────── Executive workspace ───────────────────────── */
function PreviewExecutiveWorkspace() {
  const me = useMember();
  const go = useNav((s) => s.go);
  const [period, setPeriod] = useState<Period>('year');
  const data = slice(period);
  const rev = data.reduce((a, d) => a + d.revenue, 0), exp = data.reduce((a, d) => a + d.expenses, 0);
  return <div className="page">
    <PageHeader eyebrow="EXECUTIVE WORKSPACE" title={`${greet()}, ${me.name.split(' ')[0]}`} subtitle="Shared view for all five founders · Friday, 5 December 2026"
      actions={<><Segmented options={periods} value={period} onChange={setPeriod} label="Period" /><Button icon={FilePlus2} variant="primary" onClick={() => go('quote-builder')}>New quotation</Button></>} />
    <div className="kpis">
      <Kpi icon={BadgeIndianRupee} label="Revenue" value={moneyShort(rev)} delta={12.4} hint="vs previous period" />
      <Kpi icon={Wallet} label="Net profit" value={moneyShort(rev - exp)} delta={8.1} hint={Math.round(((rev - exp) / rev) * 100) + '% margin'} />
      <Kpi icon={Contact} label="Open pipeline" value={moneyShort(pipelineValue)} delta={5.6} hint={leads.length + ' leads'} />
      <Kpi icon={Briefcase} label="Active projects" value={projects.filter((p) => p.status !== 'Delivered').length} hint="1 at risk" />
      <Kpi icon={CheckCheck} label="Pending approvals" value={pendingApprovals.length} hint="2 need you" />
      <Kpi icon={AlertTriangle} label="Outstanding" value={moneyShort(outstanding)} delta={-3.2} invert hint="receivables" />
    </div>
    <div className="grid g-3-1">
      <Card title="Revenue vs expenses" subtitle="All business lines · INR" actions={<Button size="sm" variant="ghost" onClick={() => go('finance')}>Finance <ArrowUpRight size={12} /></Button>}>
        <TrendChart data={data} x="month" series={[{ key: 'revenue', label: 'Revenue' }, { key: 'expenses', label: 'Expenses' }, { key: 'target', label: 'Target', dashed: true }]} height={240} />
      </Card>
      <ApprovalsMini />
    </div>
    <div className="grid g-2">
      <Card title="Customer pipeline" subtitle="Leads per stage" actions={<Button size="sm" variant="ghost" onClick={() => go('crm')}>CRM <ArrowUpRight size={12} /></Button>}>
        <Bars data={pipelineByStage} x="stage" series={[{ key: 'count', label: 'Leads' }]} height={200} />
      </Card>
      <Card title="Department performance" subtitle="Delivery score this month">
        <Bars horizontal data={[{ d: 'Engineering', score: 86 }, { d: 'Sales', score: 78 }, { d: 'Marketing', score: 72 }, { d: 'Operations', score: 91 }, { d: 'Finance', score: 95 }]} x="d" series={[{ key: 'score', label: 'Score' }]} height={200} />
      </Card>
    </div>
    <div className="grid g-3">
      <Meetings />
      <Targets />
      <ActivityFeed />
    </div>
    <div className="grid g-2">
      <Card title="Active projects" flush actions={<Button size="sm" variant="ghost" onClick={() => go('projects')}>All projects</Button>}>
        <DataTable rows={projects.filter((p) => p.status !== 'Delivered')} onRowClick={(p) => go('projects', p.id)} columns={[
          { key: 'n', header: 'Project', render: (p) => <span className="cell-main"><b>{p.name}</b><small>{p.customer}</small></span> },
          { key: 's', header: 'Status', render: (p) => <Badge>{p.status}</Badge> },
          { key: 'p', header: 'Progress', render: (p) => <span className="row gap-6"><Progress value={p.progress} /><small className="num">{p.progress}%</small></span>, width: 140 },
          { key: 'd', header: 'Due', render: (p) => fmtDate(p.due), align: 'right' },
        ]} />
      </Card>
      <div className="stack">
        <Card title="Pending quotations & agreements" flush>
          <ul className="list">{quotations.filter((q) => ['Pending Approval', 'Sent', 'Approved'].includes(q.status)).map((q) => <li key={q.id} className="list-row clickable" onClick={() => go('quote-pdf', q.id)}>
            <span className="list-main"><b>{q.customer}</b><small>{q.number} · {q.owner}</small></span><span className="num">{money(q.total)}</span><Badge>{q.status}</Badge></li>)}</ul>
        </Card>
        <AnnouncementsMini />
      </div>
    </div>
  </div>;
}

/* ───────────────────────── Company overview ───────────────────────── */
function PreviewCompanyOverview() {
  const [tab, setTab] = useState<'Summary' | 'Departments' | 'Customers'>('Summary');
  const depts = ['Engineering', 'Sales', 'Marketing', 'Operations', 'Finance'].map((d) => ({ d, people: staff.filter((s) => s.department === d).length + 1, projects: projects.filter((p) => p.department === d).length }));
  return <div className="page">
    <PageHeader eyebrow="WORKSPACE" title="Company overview" subtitle="AscelStack Technologies Pvt. Ltd. · Kolkata, India" actions={<Button icon={Download} onClick={() => toast('Company report exported (PDF)')}>Export report</Button>} />
    <Tabs tabs={['Summary', 'Departments', 'Customers'] as const} value={tab} onChange={setTab} />
    {tab === 'Summary' && <>
      <div className="kpis">
        <Kpi label="FY revenue" value={moneyShort(revenueSeries.reduce((a, r) => a + r.revenue, 0))} delta={21} hint="YoY" />
        <Kpi label="Customers" value={customers.length + 57} delta={14} hint="active accounts" />
        <Kpi label="Team" value={staff.length + 5} hint="5 founders · 9 staff" />
        <Kpi label="MRR" value={moneyShort(486_000_00)} delta={6.3} />
      </div>
      <div className="grid g-3-1">
        <Card title="12-month revenue trend"><TrendChart data={revenueSeries} x="month" series={[{ key: 'revenue', label: 'Revenue' }, { key: 'target', label: 'Target', dashed: true }]} kind="line" /></Card>
        <Card title="Revenue mix"><Donut data={[{ name: 'Software', value: 41 }, { name: 'Websites', value: 22 }, { name: 'Marketing', value: 18 }, { name: 'SaaS', value: 12 }, { name: 'AMC', value: 7 }]} /></Card>
      </div>
      <div className="grid g-2"><Targets /><ActivityFeed /></div>
    </>}
    {tab === 'Departments' && <Card flush title="Departments"><DataTable rows={depts.map((d) => ({ id: d.d, ...d }))} columns={[
      { key: 'd', header: 'Department', render: (r) => <b>{r.d}</b> },
      { key: 'p', header: 'People', render: (r) => r.people, align: 'right', sort: (r) => r.people },
      { key: 'pr', header: 'Projects', render: (r) => r.projects, align: 'right', sort: (r) => r.projects },
      { key: 's', header: 'Health', render: (r) => <Badge>{r.projects > 2 ? 'At risk' : 'Healthy'}</Badge> },
    ]} /></Card>}
    {tab === 'Customers' && <Card title="Customer growth"><Bars data={revenueSeries.map((r, i) => ({ month: r.month, new: [3, 4, 2, 6, 5, 4, 7, 6, 5, 8, 7, 7][i] }))} x="month" series={[{ key: 'new', label: 'New customers' }]} /></Card>}
  </div>;
}

/* ───────────────────────── Founder dashboards ───────────────────────── */
function FounderHeader({ role, title, sub }: { role: FounderRole; title: string; sub: string }) {
  const me = useMember();
  const mine = me.role === role;
  return <>
    <PageHeader eyebrow={`${role} DASHBOARD${mine ? ' · YOURS' : ' · READ-ONLY'}`} title={title} subtitle={sub}
      actions={<Button icon={Download} onClick={() => toast(`${role} report exported`)}>Export</Button>} />
    <DashScope role={role} />
  </>;
}

/** Wraps a founder dashboard: other founders' dashboards render read-only (no navigation into actions). */
function FounderPage({ role, children }: { role: FounderRole; children: React.ReactNode }) {
  const me = useMember();
  const ro = me.role !== role;
  return <ReadOnly.Provider value={ro}><div className={ro ? 'page read-only' : 'page'}>{children}</div></ReadOnly.Provider>;
}

function PreviewCeoDashboard() {
  const go = useNav((s) => s.go);
  return <FounderPage role="CEO">
    <FounderHeader role="CEO" title="Company performance" sub="Strategy, targets, decisions and acquisition" />
    <div className="kpis">
      <Kpi icon={TrendingUp} label="Revenue vs target" value="92%" delta={4} hint="FY to date" />
      <Kpi icon={Users} label="New customers (Q3)" value="18" delta={12} />
      <Kpi icon={Target} label="Win rate" value="31%" delta={3} />
      <Kpi icon={CalendarClock} label="Partner meetings" value="6" hint="this week" />
    </div>
    <div className="grid g-3-1">
      <Card title="Revenue against target"><TrendChart data={revenueSeries} x="month" series={[{ key: 'revenue', label: 'Revenue' }, { key: 'target', label: 'Target', dashed: true }]} /></Card>
      <Card title="Customer acquisition by source"><Donut data={leadSources} /></Card>
    </div>
    <div className="grid g-3">
      <Card title="Strategic initiatives" flush><ul className="list">{[
        ['Launch AscelBill v5 SaaS', 'Diya Shah', 60, 'In progress'], ['Expand to Bengaluru market', 'Anika Rao', 25, 'Planning'], ['Hire 4 engineers', 'Diya Shah', 50, 'In progress'], ['ISO 27001 readiness', 'Rohan Iyer', 15, 'At risk'],
      ].map(([t, o, p, s]) => <li key={String(t)} className="list-row"><span className="list-main"><b>{t}</b><small>{o}</small></span><Progress value={Number(p)} /><Badge>{String(s)}</Badge></li>)}</ul></Card>
      <Card title="Major decisions log" flush><ul className="list">{[
        ['Adopt Cashfree for payment links', 'Approved · 3/5', '28 Nov'], ['Raise minimum price for websites', 'Approved · 5/5', '20 Nov'], ['Open Pune sales desk', 'Deferred', '12 Nov'],
      ].map(([t, s, d]) => <li key={t} className="list-row"><span className="list-main"><b>{t}</b><small>{s}</small></span><small className="muted">{d}</small></li>)}</ul></Card>
      <ApprovalsMini />
    </div>
    <Card title="Department reports" flush actions={<Button size="sm" variant="ghost" onClick={() => go('overview')}>Overview</Button>}>
      <DataTable rows={[
        { id: 'e', d: 'Engineering', lead: 'Diya Shah', kpi: 'Sprint velocity 42 pts', status: 'Healthy', note: 'Vertex portal on track' },
        { id: 's', d: 'Sales', lead: 'Anika Rao', kpi: '₹9.5 L of ₹12 L', status: 'At risk', note: 'Two large deals in negotiation' },
        { id: 'm', d: 'Marketing', lead: 'Kabir Sen', kpi: 'CPL ₹486', status: 'Healthy', note: 'Winter campaign live' },
        { id: 'f', d: 'Finance', lead: 'Rohan Iyer', kpi: 'DSO 34 days', status: 'Healthy', note: '₹2.8 L receivable' },
      ]} columns={[
        { key: 'd', header: 'Department', render: (r) => <b>{r.d}</b> }, { key: 'l', header: 'Lead', render: (r) => <span className="row gap-6"><Avatar name={r.lead} />{r.lead}</span> },
        { key: 'k', header: 'Key metric', render: (r) => r.kpi }, { key: 's', header: 'Status', render: (r) => <Badge>{r.status}</Badge> }, { key: 'n', header: 'Note', render: (r) => <span className="muted">{r.note}</span> },
      ]} />
    </Card>
  </FounderPage>;
}

function PreviewCtoDashboard() {
  const techSpend = expenses.filter((e) => ['Infrastructure', 'Software', 'Hardware'].includes(e.category));
  return <FounderPage role="CTO">
    <FounderHeader role="CTO" title="Technology" sub="Delivery, infrastructure, repositories and engineering team" />
    <div className="kpis">
      <Kpi icon={Rocket} label="Deploys this week" value="14" delta={8} />
      <Kpi icon={Server} label="Uptime (30d)" value="99.94%" />
      <Kpi icon={AlertTriangle} label="Open bugs" value={bugs.length + 9} delta={-12} invert />
      <Kpi icon={Wallet} label="Tech spend (Dec)" value={moneyShort(techSpend.reduce((a, e) => a + e.amount, 0))} />
    </div>
    <div className="grid g-2">
      <Card title="Deployment status" flush><DataTable rows={deployments.map((d) => ({ id: d.service, ...d }))} columns={[
        { key: 's', header: 'Service', render: (d) => <span className="cell-main"><b>{d.service}</b><small>{d.env}</small></span> },
        { key: 'v', header: 'Version', render: (d) => <code>{d.version}</code> }, { key: 'st', header: 'Status', render: (d) => <Badge>{d.status}</Badge> },
        { key: 'u', header: 'Uptime', render: (d) => d.uptime, align: 'right' },
      ]} /></Card>
      <Card title="Bug tracker" flush><DataTable rows={bugs} columns={[
        { key: 'i', header: 'ID', render: (b) => <code>{b.id}</code> }, { key: 't', header: 'Issue', render: (b) => <span className="cell-main"><b>{b.title}</b><small>{b.repo}</small></span> },
        { key: 's', header: 'Severity', render: (b) => <Badge>{b.sev}</Badge> }, { key: 'a', header: 'Owner', render: (b) => <Avatar name={b.assignee} /> },
      ]} /></Card>
    </div>
    <div className="grid g-3">
      <Card title="GitHub repositories" subtitle="Integration pending — sample data" flush><ul className="list">{[['ascelstack', 'main · 57caa56', 3], ['ascelbill', 'release/4.2 · 4.2.1', 7], ['vertex-portal', 'develop · a91f0c2', 12], ['qr-ordering', 'main · 0c1d9e4', 2]].map(([r, b, pr]) => <li className="list-row" key={String(r)}><GitBranch size={14} className="muted" /><span className="list-main"><b>{r}</b><small>{b}</small></span><Badge tone="blue" dot={false}>{pr} PRs</Badge></li>)}</ul></Card>
      <Card title="Engineering team" flush><ul className="list">{staff.filter((s) => s.department === 'Engineering').map((s) => <li key={s.id} className="list-row"><Avatar name={s.name} /><span className="list-main"><b>{s.name}</b><small>{s.designation}</small></span><span className="muted">{tasks.filter((t) => t.assignee === s.name && t.status !== 'Done').length} open</span></li>)}</ul></Card>
      <Card title="Infrastructure"><div className="meters">{[['Supabase DB', 38], ['R2 storage', 12], ['Worker requests', 21], ['Build minutes', 64]].map(([n, v]) => <div key={String(n)}><div className="row between"><span>{n}</span><span className="muted num">{v}%</span></div><Progress value={Number(v)} tone={Number(v) > 60 ? 'amber' : 'accent'} /></div>)}</div></Card>
    </div>
  </FounderPage>;
}

function PreviewCfoDashboard() {
  const go = useNav((s) => s.go);
  const cash = revenueSeries.map((r) => ({ month: r.month, inflow: r.revenue, outflow: r.expenses }));
  return <FounderPage role="CFO">
    <FounderHeader role="CFO" title="Finance" sub="Income, cash flow, receivables, payroll and approvals" />
    <div className="kpis">
      <Kpi icon={BadgeIndianRupee} label="Income (Dec MTD)" value={moneyShort(1_086_000_00 / 2)} delta={6} />
      <Kpi icon={Wallet} label="Expenses (Dec MTD)" value={moneyShort(expenses.reduce((a, e) => a + e.amount, 0))} delta={2} invert />
      <Kpi label="Cash in bank" value={moneyShort(4_820_000_00)} hint="3 accounts" />
      <Kpi icon={AlertTriangle} label="Receivables" value={moneyShort(outstanding)} hint="1 overdue" />
    </div>
    <div className="grid g-3-1">
      <Card title="Cash flow" subtitle="Inflow vs outflow"><Bars data={cash} x="month" series={[{ key: 'inflow', label: 'Inflow' }, { key: 'outflow', label: 'Outflow' }]} fmt="money" height={240} /></Card>
      <Card title="Profit & loss · FY">
        <dl className="pl">{[['Revenue', 10_157_000_00], ['Cost of delivery', -3_820_000_00], ['Gross profit', 6_337_000_00], ['Operating expenses', -2_049_000_00], ['Payroll', -1_620_000_00], ['Net profit', 2_668_000_00]].map(([k, v]) => <div key={String(k)} className={String(k).includes('profit') ? 'strong' : ''}><dt>{k}</dt><dd className="num">{money(Number(v))}</dd></div>)}</dl>
      </Card>
    </div>
    <div className="grid g-3">
      <Card title="Outstanding balances" flush actions={<Button size="sm" variant="ghost" onClick={() => go('invoices')}>Invoices</Button>}><ul className="list">{invoices.filter((i) => i.amount > i.paid && i.status !== 'Draft').map((i) => <li key={i.id} className="list-row"><span className="list-main"><b>{i.customer}</b><small>{i.number} · due {fmtDate(i.due)}</small></span><span className="num">{money(i.amount - i.paid)}</span><Badge>{i.status}</Badge></li>)}</ul></Card>
      <Card title="Partner investments" flush><ul className="list">{[['Aarav Mehta', 1_500_000_00], ['Diya Shah', 1_000_000_00], ['Rohan Iyer', 1_000_000_00], ['Anika Rao', 750_000_00], ['Kabir Sen', 750_000_00]].map(([n, v]) => <li key={String(n)} className="list-row"><Avatar name={String(n)} /><span className="list-main"><b>{n}</b></span><span className="num">{money(Number(v))}</span></li>)}</ul></Card>
      <ApprovalsMini />
    </div>
    <div className="row gap-8"><Button icon={Download} onClick={() => toast('P&L exported as PDF')}>P&L · PDF</Button><Button icon={Download} onClick={() => toast('Ledger exported as Excel (formula-safe)')}>Ledger · Excel</Button><Button icon={Download} onClick={() => toast('GST summary exported')}>GST summary</Button></div>
  </FounderPage>;
}

function PreviewCooDashboard() {
  return <FounderPage role="COO">
    <FounderHeader role="COO" title="Operations" sub="Delivery, productivity, onboarding and operational KPIs" />
    <div className="kpis">
      <Kpi label="On-time delivery" value="87%" delta={5} />
      <Kpi label="Avg. onboarding time" value="4.2 days" delta={-9} invert />
      <Kpi label="Tasks closed (week)" value="38" delta={11} />
      <Kpi label="Utilisation" value="78%" />
    </div>
    <div className="grid g-2">
      <Card title="Staff productivity" subtitle="Tasks closed this month"><Bars horizontal data={staff.filter((s) => s.status === 'Active').map((s) => ({ n: s.name.split(' ')[0], v: 6 + (s.name.length % 9) }))} x="n" series={[{ key: 'v', label: 'Tasks' }]} height={240} /></Card>
      <Card title="Lead pipeline" subtitle="Value by stage"><Bars data={pipelineByStage} x="stage" series={[{ key: 'value', label: 'Value' }]} fmt="money" height={240} /></Card>
    </div>
    <div className="grid g-2">
      <Card title="Customer onboarding" flush><ul className="list">{[['Lotus Wellness Spa', 'WhatsApp templates pending', 40], ['Pinnacle Realty', 'Kick-off scheduled 09 Dec', 10], ['Sunrise Dental Clinic', 'Completed', 100]].map(([c, s, p]) => <li key={String(c)} className="list-row"><span className="list-main"><b>{c}</b><small>{s}</small></span><Progress value={Number(p)} /></li>)}</ul></Card>
      <Card title="Daily operations report · 05 Dec" flush><ul className="list">{[['Check-ins', '8 of 9 staff · 1 on leave'], ['Follow-ups due', '6 today · 2 overdue'], ['Projects at risk', 'Apex SEO — Q4 sprint'], ['Support tickets', '3 open · median 2h response'], ['Market research', 'Bengaluru restaurant survey 64% complete']].map(([k, v]) => <li key={k} className="list-row"><span className="list-main"><b>{k}</b><small>{v}</small></span></li>)}</ul></Card>
    </div>
  </FounderPage>;
}

function PreviewCmoDashboard() {
  const go = useNav((s) => s.go);
  return <FounderPage role="CMO">
    <FounderHeader role="CMO" title="Marketing" sub="Campaigns, organic growth, content and conversion" />
    <div className="kpis">
      <Kpi icon={Megaphone} label="Marketing leads (30d)" value="177" delta={18} />
      <Kpi label="Cost per lead" value="₹486" delta={-7} invert />
      <Kpi label="Ad spend (Dec)" value={moneyShort(campaigns.reduce((a, c) => a + c.spend, 0))} />
      <Kpi label="Lead → customer" value="14.2%" delta={2} />
    </div>
    <div className="grid g-3-1">
      <Card title="Organic vs paid leads"><TrendChart data={revenueSeries.map((r, i) => ({ month: r.month, organic: 20 + i * 3 + (i % 3) * 4, paid: 30 + (i % 4) * 6 }))} x="month" fmt="number" series={[{ key: 'organic', label: 'Organic' }, { key: 'paid', label: 'Paid' }]} /></Card>
      <Card title="Lead sources"><Donut data={leadSources} /></Card>
    </div>
    <div className="grid g-2">
      <Card title="Campaigns" flush actions={<Button size="sm" variant="ghost" onClick={() => go('marketing')}>Analytics</Button>}><DataTable rows={campaigns.map((c) => ({ id: c.name, ...c }))} columns={[
        { key: 'n', header: 'Campaign', render: (c) => <span className="cell-main"><b>{c.name}</b><small>{c.channel}</small></span> },
        { key: 's', header: 'Status', render: (c) => <Badge>{c.status}</Badge> }, { key: 'l', header: 'Leads', render: (c) => c.leads, align: 'right' },
        { key: 'sp', header: 'Spend', render: (c) => c.spend ? money(c.spend) : '—', align: 'right' },
      ]} /></Card>
      <Card title="Content calendar" flush><ul className="list">{contentCalendar.map((c) => <li key={c.title} className="list-row"><span className="time-chip">{c.day}</span><span className="list-main"><b>{c.title}</b><small>{c.channel} · {c.owner}</small></span><Badge>{c.status}</Badge></li>)}</ul></Card>
    </div>
  </FounderPage>;
}

/* ───────────────────────── Staff workspace ───────────────────────── */
function PreviewStaffWorkspace() {
  const me = useMember();
  const go = useNav((s) => s.go);
  const self = staff.find((s) => s.name === me.name) ?? staff[0];
  const myLeads = leads.filter((l) => l.owner === self.name);
  const myTasks = tasks.filter((t) => t.assignee === self.name);
  const [checkedIn, setCheckedIn] = useState(true);
  const commission = 12_400_00;
  const pct = Math.round((self.achieved / self.target) * 100);
  const due = useMemo(() => myLeads.filter((l) => l.nextFollowUp !== '—').sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp)), [myLeads]);
  return <div className="page">
    <PageHeader eyebrow="MY WORKSPACE" title={`${greet()}, ${me.name.split(' ')[0]}`} subtitle={`${self.designation} · ${self.department} · reports to ${self.manager}`}
      actions={<><Button icon={LogIn} variant={checkedIn ? 'secondary' : 'primary'} onClick={() => { setCheckedIn(!checkedIn); toast(checkedIn ? 'Checked out at ' + new Date().toTimeString().slice(0, 5) : 'Checked in — saved locally, pending sync'); }}>{checkedIn ? 'Check out' : 'Check in'}</Button>
        <Button icon={FilePlus2} variant="primary" onClick={() => go('quote-builder')}>New quotation</Button></>} />
    <div className="kpis">
      <Kpi icon={Target} label="Sales target (Dec)" value={pct + '%'} hint={`${moneyShort(self.achieved)} of ${moneyShort(self.target)}`} />
      <Kpi icon={BadgeIndianRupee} label="Commission earned" value={money(commission)} delta={22} />
      <Kpi icon={Contact} label="My open leads" value={myLeads.filter((l) => !['Converted', 'Lost'].includes(l.stage)).length} hint={due.length + ' follow-ups'} />
      <Kpi icon={Clock} label="Today" value={checkedIn ? 'In · 09:42' : 'Not checked in'} hint="Office" />
    </div>
    <div className="grid g-3-1">
      <Card title="Follow-ups" subtitle="Your leads, soonest first" flush actions={<Button size="sm" variant="ghost" onClick={() => go('crm')}>My leads</Button>}>
        <DataTable rows={due} onRowClick={(l) => go('crm', l.id)} columns={[
          { key: 'c', header: 'Lead', render: (l) => <span className="cell-main"><b>{l.company}</b><small>{l.contact} · {l.phone}</small></span> },
          { key: 's', header: 'Stage', render: (l) => <Badge>{l.stage}</Badge> },
          { key: 'v', header: 'Value', render: (l) => money(l.value), align: 'right' },
          { key: 'n', header: 'Next', render: (l) => fmtDate(l.nextFollowUp), align: 'right' },
        ]} />
      </Card>
      <Card title="Target progress"><div className="ring-wrap"><Spark values={[8, 12, 15, 22, 30, 41, 55, 62, 70, 79]} height={60} /><Progress value={pct} /><p className="muted">{moneyShort(self.target - self.achieved)} to go · 26 days left</p></div></Card>
    </div>
    <div className="grid g-3">
      <Card title="My tasks" flush actions={<Button size="sm" variant="ghost" onClick={() => go('kanban')}>Board</Button>}><ul className="list">{myTasks.map((t) => <li key={t.id} className="list-row"><code>{t.id}</code><span className="list-main"><b>{t.title}</b><small>{t.project}</small></span><Badge>{t.status}</Badge></li>)}</ul></Card>
      <Card title="Quick actions"><div className="quick">{[
        ['Daily work report', 'attendance'], ['Request leave', 'attendance'], ['Submit reimbursement', 'approvals'], ['My payslips', 'payroll'], ['Service catalogue', 'catalogue'], ['Support request', 'announcements'],
      ].map(([l, p]) => <button key={l} onClick={() => go(p)}>{l}<ArrowUpRight size={12} /></button>)}</div></Card>
      <AnnouncementsMini />
    </div>
  </div>;
}

/* ───────────────────────── Live dashboards ─────────────────────────
 * Signed in, every dashboard is built from /v1/dashboard and the member's own records. The server only returns
 * the sections the member's role may read, so each card renders only when its data is present. */
type Focus = 'executive' | 'company' | 'CEO' | 'CTO' | 'CFO' | 'COO' | 'CMO' | 'staff';
const headings: Record<Focus, [string, string]> = {
  executive: ['EXECUTIVE WORKSPACE', 'Shared view for the founders'],
  company: ['WORKSPACE', 'Company overview'],
  CEO: ['CEO DASHBOARD', 'Company performance'],
  CTO: ['CTO DASHBOARD', 'Technology & delivery'],
  CFO: ['CFO DASHBOARD', 'Finance'],
  COO: ['COO DASHBOARD', 'Operations'],
  CMO: ['CMO DASHBOARD', 'Marketing'],
  staff: ['MY WORKSPACE', 'Your work today'],
};

function LiveDashboard({ focus }: { focus: Focus }) {
  const me = useMember();
  const go = useNav((s) => s.go);
  const { data, error, loading, reload } = useWorkspaceCall(() => workspace.dashboard());
  const approvals = useRecords<{ id: string; rev?: number; title: string; type: string; requester: string; status: string; amount?: number }>('approvals', []);
  const tasks = useRecords<{ id: string; rev?: number; title: string; project: string; status: string; assignee: string; due: string }>('tasks', []);
  const [eyebrow, title] = headings[focus];
  const personal = focus === 'executive' || focus === 'staff';
  const founderFocus = (founderRoles as readonly string[]).includes(focus) ? focus as FounderRole : null;
  const ro = !!founderFocus && me.role !== founderFocus;
  const header = <>
    <PageHeader eyebrow={founderFocus ? `${eyebrow} · ${ro ? 'READ-ONLY' : 'YOURS'}` : eyebrow} title={personal ? `${greet()}, ${me.name.split(' ')[0]}` : title}
      subtitle={personal ? title : 'Live workspace data'}
      actions={<><Button onClick={() => { void reload(); void approvals.reload(); void tasks.reload(); }}>Refresh</Button>{!ro && <Button icon={FilePlus2} variant="primary" onClick={() => go('quote-builder')}>New quotation</Button>}</>} />
    {founderFocus && <DashScope role={founderFocus} />}
  </>;
  const pageClass = ro ? 'page read-only' : 'page';
  if (loading && !data) return <div className={pageClass}>{header}<Card><Skeleton /></Card></div>;
  if (error || !data) return <div className={pageClass}>{header}<Card><EmptyState title="The dashboard could not load" body={error ?? undefined} action={<Button onClick={() => void reload()}>Try again</Button>} /></Card></div>;

  const { leads: l, finance: f, projects: p, tasks: t } = data;
  const months = f?.months.map((m) => ({ month: m.month, revenue: m.revenue, invoiced: m.invoiced, expenses: m.expenses })) ?? [];
  const revenue = months.reduce((a, m) => a + m.revenue, 0), spent = months.reduce((a, m) => a + m.expenses, 0);
  const byStage = l ? Object.entries(l.byStage).map(([stage, count]) => ({ stage, count })) : [];
  const byStatus = p ? Object.entries(p).map(([status, count]) => ({ status, count })) : [];
  const activeProjects = p ? Object.entries(p).filter(([s]) => s !== 'Delivered').reduce((a, [, n]) => a + n, 0) : 0;
  const pending = approvals.rows.filter((a) => a.status === 'Pending');
  const myTasks = tasks.rows.filter((x) => x.assignee === me.name && x.status !== 'Done');
  const showFinance = f && ['executive', 'company', 'CEO', 'CFO'].includes(focus);
  const showLeads = l && focus !== 'CTO';

  return <div className={pageClass}>
    {header}
    <div className="kpis">
      {f && <Kpi icon={BadgeIndianRupee} label="Collected this month" value={moneyShort(f.collectedThisMonth)} />}
      {f && <Kpi icon={Wallet} label="Revenue · 12 months" value={moneyShort(revenue)} hint={revenue ? Math.round(((revenue - spent) / revenue) * 100) + '% after expenses' : undefined} />}
      {l && <Kpi icon={Contact} label="Open pipeline" value={moneyShort(l.pipeline)} hint={`${l.open} open leads`} />}
      {l && <Kpi icon={CalendarClock} label="Follow-ups due" value={l.dueToday} hint="today or overdue" />}
      {p && <Kpi icon={Briefcase} label="Active projects" value={activeProjects} hint={p['At risk'] ? `${p['At risk']} at risk` : undefined} />}
      {t && <Kpi icon={Clock} label="Open tasks" value={t.open} hint={`${t.mine} mine · ${t.overdue} overdue`} />}
      {data.approvals !== undefined && <Kpi icon={CheckCheck} label="Pending approvals" value={data.approvals} />}
      {f && <Kpi icon={AlertTriangle} label="Outstanding" value={moneyShort(f.outstanding)} hint={f.overdue ? `${moneyShort(f.overdue)} overdue` : 'receivables'} />}
      {data.customers !== undefined && <Kpi icon={Users} label="Customers" value={data.customers} />}
    </div>
    {showFinance && <Card title="Revenue vs expenses" subtitle="Last 12 months · payments received and approved expenses">
      {months.some((m) => m.revenue || m.expenses || m.invoiced)
        ? <TrendChart data={months} x="month" series={[{ key: 'revenue', label: 'Collected' }, { key: 'invoiced', label: 'Invoiced', dashed: true }, { key: 'expenses', label: 'Expenses' }]} height={240} />
        : <EmptyState title="No payments or expenses recorded yet" />}
    </Card>}
    <div className="grid g-2">
      {showLeads && <Card title="Customer pipeline" subtitle="Leads per stage" actions={ro ? undefined : <Button size="sm" variant="ghost" onClick={() => go('crm')}>CRM <ArrowUpRight size={12} /></Button>}>
        {byStage.length ? <Bars data={byStage} x="stage" series={[{ key: 'count', label: 'Leads' }]} height={200} /> : <EmptyState title="No leads yet" />}
      </Card>}
      {showLeads && <Card title="Lead sources">{l.bySource.length ? <Donut data={l.bySource} /> : <EmptyState title="No leads yet" />}</Card>}
      {p && <Card title="Projects by status" actions={ro ? undefined : <Button size="sm" variant="ghost" onClick={() => go('projects')}>Projects <ArrowUpRight size={12} /></Button>}>
        {byStatus.length ? <Bars data={byStatus} x="status" series={[{ key: 'count', label: 'Projects' }]} height={200} /> : <EmptyState title="No projects yet" />}
      </Card>}
      <Card title="Pending approvals" subtitle={`${pending.length} waiting`} flush actions={ro ? undefined : <Button size="sm" variant="ghost" onClick={() => go('approvals')}>Open center <ArrowUpRight size={12} /></Button>}>
        {pending.length ? <ul className="list">{pending.slice(0, 5).map((a) => <li key={a.id} className={ro ? 'list-row' : 'list-row clickable'} onClick={ro ? undefined : () => go('approvals', a.id)}>
          <span className="list-main"><b>{a.title}</b><small>{a.type} · {a.requester}</small></span>
          {a.amount !== undefined && <span className="num">{money(a.amount)}</span>}
        </li>)}</ul> : <EmptyState title="Nothing waiting" />}
      </Card>
      {!ro && <Card title="My open tasks" flush actions={<Button size="sm" variant="ghost" onClick={() => go('kanban')}>Board</Button>}>
        {myTasks.length ? <ul className="list">{myTasks.slice(0, 6).map((x) => <li key={x.id} className="list-row"><span className="list-main"><b>{x.title}</b><small>{x.project} · due {x.due === '—' ? '—' : fmtDate(x.due)}</small></span><Badge>{x.status}</Badge></li>)}</ul>
          : <EmptyState title="No open tasks assigned to you" />}
      </Card>}
    </div>
  </div>;
}

const choose = (focus: Focus, Preview: () => React.JSX.Element) => function Dashboard() {
  return useIsLive() ? <LiveDashboard focus={focus} /> : <Preview />;
};
export const ExecutiveWorkspace = choose('executive', PreviewExecutiveWorkspace);
export const CompanyOverview = choose('company', PreviewCompanyOverview);
export const CeoDashboard = choose('CEO', PreviewCeoDashboard);
export const CtoDashboard = choose('CTO', PreviewCtoDashboard);
export const CfoDashboard = choose('CFO', PreviewCfoDashboard);
export const CooDashboard = choose('COO', PreviewCooDashboard);
export const CmoDashboard = choose('CMO', PreviewCmoDashboard);
export const StaffWorkspace = choose('staff', PreviewStaffWorkspace);
