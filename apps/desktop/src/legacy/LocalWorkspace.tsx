import { DesktopShell } from './DesktopShell';
import { invoke } from '@tauri-apps/api/core';
import { ArrowRight, BriefcaseBusiness, CalendarClock, CircleCheck, Clock3, FolderOpen, Grid2X2, HardDrive, LogOut, Plus, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { errorMessage } from '../liveApi';

const statuses = ['Planned', 'In progress', 'In review', 'Completed'] as const;
type Status = (typeof statuses)[number];
type Draft = { id: string; name: string; team: string; status: Status; due_date: string | null; revision: number | null };
type Project = Omit<Draft, 'revision'> & { revision: number };
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

export function LocalWorkspace({ showcase, onWorkingChange }: {
  showcase: ReactNode;
  onWorkingChange: (working: boolean) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [section, setSection] = useState('overview');
  const [draft, setDraft] = useState<Draft>();

  useEffect(() => {
    onWorkingChange(opened);
    document.title = (opened ? 'Projects' : 'Welcome') + ' · AscelStack One';
  }, [opened, onWorkingChange]);

  async function openWorkspace() {
    setBusy(true);
    setNotice('');
    try {
      setProjects(await invoke<Project[]>('local_open'));
      setOpened(true);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function closeWorkspace() {
    setBusy(true);
    try {
      await invoke('local_close');
      setOpened(false);
      setDraft(undefined);
      setProjects([]);
      setNotice('');
      setSearch('');
      setStatus('');
      setSection('overview');
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function edit(project?: Project) {
    setNotice('');
    setDraft(project
      ? { ...project }
      : { id: crypto.randomUUID(), name: '', team: '', status: 'Planned', due_date: null, revision: null });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setNotice('');
    try {
      const project = await invoke<Project>('local_save', { project: draft });
      setProjects((existing) => [project, ...existing.filter(({ id }) => id !== project.id)]);
      setDraft(undefined);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!opened) return <main className="entry">
    <section className="welcome-panel">
      <div className="entry-brand"><img src="/brand/mark-light.svg" alt="" /></div>
      <p className="eyebrow"><span /> DESKTOP WORKSPACE</p>
      <h1>Welcome to<br />AscelStack One.</h1>
      <p className="entry-copy">Create and manage projects in a workspace saved on this Mac.</p>
      <button className="primary" disabled={busy} onClick={() => void openWorkspace()}>
        {busy ? 'Opening workspace…' : 'Open workspace'} <ArrowRight size={19} />
      </button>
      <p className="access-note"><HardDrive size={15} /> Local workspace · Works offline</p>
      {notice && <p className="live-notice" role="alert">{notice}</p>}
    </section>
    {showcase}
  </main>;

  const query = search.trim().toLowerCase();
  const visible = projects.filter((project) => (!status || project.status === status)
    && (!query || project.name.toLowerCase().includes(query) || project.team.toLowerCase().includes(query)));
  const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const outstanding = projects.filter((project) => project.status !== 'Completed');
  const statusCounts = statuses.map((option) => ({
    label: option,
    value: projects.filter((project) => project.status === option).length,
  }));
  const deadlines = [
    { label: 'Overdue', value: outstanding.filter((project) => project.due_date && project.due_date < today).length },
    { label: 'Due today', value: outstanding.filter((project) => project.due_date === today).length },
    { label: 'Upcoming', value: outstanding.filter((project) => project.due_date && project.due_date > today).length },
    { label: 'No due date', value: outstanding.filter((project) => !project.due_date).length },
  ];
  const teamCounts = new Map<string, number>();
  for (const { team } of projects) teamCounts.set(team, (teamCounts.get(team) ?? 0) + 1);
  const teams = [...teamCounts].map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label)).slice(0, 5);
  const metrics = [
    { label: 'Total projects', value: projects.length, Icon: BriefcaseBusiness },
    { label: 'Planned', value: statusCounts[0].value, Icon: CalendarClock },
    { label: 'In progress', value: statusCounts[1].value, Icon: Clock3 },
    { label: 'Overdue', value: deadlines[0].value, Icon: CalendarClock },
    { label: 'In review', value: statusCounts[2].value, Icon: FolderOpen },
    { label: 'Completed', value: statusCounts[3].value, Icon: CircleCheck },
  ];
  return <DesktopShell name="AscelStack One" context="Local workspace" selected={section}
    items={[
      { key: 'overview', label: 'Overview', icon: Grid2X2 },
      { key: 'projects', label: 'Projects', icon: BriefcaseBusiness },
    ]}
    onSelect={(key) => {
      setSection(key);
      document.getElementById('desk-' + key)?.scrollIntoView({ block: 'start' });
    }}>
    <div className="dashboard-top">
      <span className="dashboard-context"><HardDrive size={16} /> Local workspace</span>
      <button className="secondary sign-out" disabled={busy} onClick={() => void closeWorkspace()}><LogOut size={15} /> Close workspace</button>
    </div>
    <main className="dashboard-main">
      <div className="dashboard-intro" id="desk-overview">
        <div><h1>Projects</h1><p>Track project status, teams, and due dates.</p></div>
        {!draft && <button className="secondary new-project" onClick={() => edit()}><Plus size={16} /> New project</button>}
      </div>
      <div className="metrics local-metrics">{metrics.map(({ label, value, Icon }, index) => <article className="report-panel metric-card" key={label}>
        <div className="metric-label"><span className={'metric-icon metric-icon-' + index}><Icon size={16} /></span>{label}</div>
        <strong>{value}</strong>
      </article>)}</div>
      <div className="desktop-chart-row">
        <StatusChart counts={statusCounts} total={projects.length} />
        <ReportBars title="Projects by team" rows={teams} empty="Add projects to see team activity." />
        <ReportBars title="Open deadlines" rows={deadlines} empty="There are no open deadlines." />
      </div>
      <div id="desk-projects" className="local-projects-heading"><h2>Project records</h2></div>
      {draft && <form className="report-panel new-project-form" onSubmit={save}>
        <h2>{draft.revision ? 'Edit project' : 'New project'}</h2>
        <div className="live-form-fields local-form-fields">
          <label>Project name<input autoFocus required maxLength={120} disabled={busy} value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label>Team<input required maxLength={80} disabled={busy} value={draft.team}
            onChange={(event) => setDraft({ ...draft, team: event.target.value })} /></label>
          <label>Status<select aria-label="Project status" value={draft.status} disabled={busy}
            onChange={(event) => setDraft({ ...draft, status: event.target.value as Status })}>
            {statuses.map((option) => <option key={option}>{option}</option>)}
          </select></label>
          <label>Due date<input type="date" value={draft.due_date ?? ''} disabled={busy}
            onChange={(event) => setDraft({ ...draft, due_date: event.target.value || null })} /></label>
        </div>
        <div className="workspace-actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => { setDraft(undefined); setNotice(''); }}>Cancel</button>
          <button className="secondary new-project" disabled={busy || !draft.name.trim() || !draft.team.trim()}>{busy ? 'Saving…' : 'Save project'}</button>
        </div>
      </form>}
      {notice && <p className="live-notice" role="alert">{notice}</p>}
      <section className="report-panel project-panel" aria-label="Project records">
        <div className="report-panel-heading local-project-toolbar">
          <label className="project-search"><Search size={15} /><input aria-label="Search projects" placeholder="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>{statuses.map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Projects table"><table>
          <thead><tr><th>Project</th><th>Team</th><th>Status</th><th>Due date</th><th>Actions</th></tr></thead>
          <tbody>{visible.map((project) => <tr key={project.id}>
            <th scope="row">{project.name}</th><td>{project.team}</td>
            <td><span className={'status ' + (project.status === 'Completed' ? 'green' : '')}><i />{project.status}</span></td>
            <td>{project.due_date ? dateFormat.format(new Date(project.due_date + 'T00:00:00Z')) : '—'}</td>
            <td><button type="button" className="secondary" disabled={Boolean(draft)} aria-label={'Edit ' + project.name} onClick={() => edit(project)}>Edit</button></td>
          </tr>)}</tbody>
        </table></div>
        {!visible.length && <p className="empty">{projects.length ? 'No projects match these filters.' : 'No projects yet. Create a project to get started.'}</p>}
      </section>
    </main>
  </DesktopShell>;
}

type Count = { label: string; value: number };

function StatusChart({ counts, total }: { counts: Count[]; total: number }) {
  const colors = ['var(--desk-blue)', 'var(--desk-violet)', 'var(--desk-amber)', 'var(--desk-teal)'];
  let offset = 0;
  const segments = counts.map(({ value }, index) => {
    const start = offset;
    offset += value / Math.max(total, 1) * 100;
    return colors[index] + ' ' + start + '% ' + offset + '%';
  });
  return <section className="report-panel mix-panel">
    <div className="report-panel-heading"><h2>Projects by status</h2></div>
    <div className="mix-layout">
      <div className="donut" aria-hidden="true" style={{ background: total ? 'conic-gradient(' + segments.join(',') + ')' : 'var(--line)' }}>
        <div><strong>{total}</strong><small>Projects</small></div>
      </div>
      <ul className="mix-legend">{counts.map(({ label, value }, index) => <li key={label}>
        <i style={{ background: colors[index] }} /><span>{label}</span><strong>{value}</strong>
      </li>)}</ul>
    </div>
  </section>;
}

function ReportBars({ title, rows, empty }: { title: string; rows: Count[]; empty: string }) {
  const ceiling = Math.max(...rows.map(({ value }) => value), 1);
  return <section className="report-panel desktop-report-list">
    <div className="report-panel-heading"><h2>{title}</h2></div>
    {rows.some(({ value }) => value) ? <ul>{rows.map(({ label, value }) => <li key={label}>
      <div><span>{label}</span><strong>{value}</strong></div>
      <span className="local-bar" aria-hidden="true"><i style={{ width: value / ceiling * 100 + '%' }} /></span>
    </li>)}</ul> : <p className="empty">{empty}</p>}
  </section>;
}
