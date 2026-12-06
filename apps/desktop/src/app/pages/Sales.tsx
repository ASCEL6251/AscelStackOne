import { useMemo, useState } from 'react';
import { CalendarClock, CircleCheckBig, Columns3, Contact, FilePlus2, Filter, Gauge, LayoutList, Lock, Mail, Pencil, Phone, Plus, Sparkles, Upload, UserPlus } from 'lucide-react';
import { customers as seedCustomers, leads as seedLeads, quotations as seedQuotations, services as seedServices, stages, staff, type Customer, type Lead, type Quotation, type Service, type Stage } from '../data';
import { toPaise, useRecords } from '../workspace';
import { fmtDate, money, moneyShort } from '../format';
import { useMember } from '../session';
import { isFounder, useNav } from '../store';
import { Avatar, Badge, Button, Card, DataTable, Drawer, EmptyState, Field, Kpi, Modal, PageHeader, Props, SearchInput, Segmented, Select, Skeleton, Tabs, Toolbar, cx, toast } from '../ui';

/* ───────────────────────── CRM & leads ───────────────────────── */
const allStages: Stage[] = [...stages, 'Lost'];
/** Colour family per pipeline stage — tokens resolve per theme in app.css (.st-*). */
const stageTone = (st: Stage) => st === 'Lost' ? 'st-lost' : st === 'New Lead' ? 'st-new' : ['Contacted', 'Interested'].includes(st) ? 'st-early'
  : ['Meeting Scheduled', 'Quotation Sent'].includes(st) ? 'st-mid' : ['Negotiation', 'Agreement Signed'].includes(st) ? 'st-late' : 'st-won';
const scoreClass = (n: number) => 'score ' + (n >= 75 ? 'hot' : n >= 55 ? 'warm' : 'cold');

export function Crm({ param }: { param?: string }) {
  const me = useMember();
  const go = useNav((s) => s.go);
  const founder = isFounder(me.role);
  const { rows, create, update, loading, error, live } = useRecords<Lead>('leads', founder ? seedLeads : seedLeads.filter((l) => l.owner === me.name));
  const services = useRecords<Service>('services', seedServices).rows;
  const [view, setView] = useState<'table' | 'board'>('board');
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('All owners');
  const [source, setSource] = useState('All sources');
  const [openId, setOpenId] = useState<string | undefined>(param && param !== 'new' ? param : undefined);
  const open = rows.find((l) => l.id === openId);
  const setOpen = (l?: Lead) => setOpenId(l?.id);
  const [creating, setCreating] = useState(param === 'new');
  const [importing, setImporting] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);

  const filtered = rows.filter((l) =>
    (owner === 'All owners' || l.owner === owner) && (source === 'All sources' || l.source === source) &&
    (!q || (l.company + l.contact + l.city + l.service + l.phone).toLowerCase().includes(q.toLowerCase())));
  const owners = ['All owners', ...new Set(rows.map((l) => l.owner))];
  const sources = ['All sources', ...new Set(rows.map((l) => l.source))];
  const move = async (id: string, stage: Stage) => {
    const lead = rows.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    if (await update(lead, { stage })) toast(`Moved to ${stage}` + (live ? '' : ' · sample data'));
  };
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);

  return <div className="page page-wide">
    <PageHeader eyebrow="SALES" title={founder ? 'CRM & leads' : 'My leads'} subtitle={`${filtered.length} leads · ${moneyShort(filtered.filter((l) => l.stage !== 'Lost').reduce((a, l) => a + l.value, 0))} pipeline`}
      actions={<><Button icon={Upload} onClick={() => setImporting(true)}>Import CSV / Excel</Button><Button icon={UserPlus} variant="primary" onClick={() => setCreating(true)}>New lead</Button></>} />
    <div className="kpis compact">
      <Kpi icon={Sparkles} label="New this week" value={rows.filter((l) => l.created >= weekAgo).length} hint="captured in 7 days" />
      <Kpi icon={CalendarClock} label="Follow-ups due" value={rows.filter((l) => l.nextFollowUp !== '—' && l.nextFollowUp <= today && !['Lost', 'Converted'].includes(l.stage)).length} hint="today or overdue" />
      <Kpi icon={Gauge} label="Avg. lead score" value={filtered.length ? Math.round(filtered.reduce((a, l) => a + l.score, 0) / filtered.length) : '—'} hint="out of 100" />
      <Kpi icon={CircleCheckBig} label="Converted" value={rows.filter((l) => l.stage === 'Converted').length} hint={rows.length ? Math.round((rows.filter((l) => l.stage === 'Converted').length / rows.length) * 100) + '% of leads' : 'no leads yet'} />
    </div>
    {error && <p className="callout red">{error}</p>}
    {loading && !rows.length && <Card><Skeleton /></Card>}
    {!loading && !error && !rows.length ? <Card className="crm-empty">
      <div>
        <span className="empty-icon"><Contact size={20} /></span>
        <h2>{founder ? 'Your pipeline is empty' : 'You have no leads yet'}</h2>
        <p>Add leads one at a time or import a spreadsheet. Each lead moves through the stages on the right until it converts or is marked lost.</p>
        <div className="row gap-8"><Button icon={UserPlus} variant="primary" onClick={() => setCreating(true)}>New lead</Button><Button icon={Upload} onClick={() => setImporting(true)}>Import CSV / Excel</Button></div>
      </div>
      <div className="stage-strip" aria-label="Pipeline stages">{allStages.map((st) => <span key={st} className={stageTone(st)}><i className="stage-dot" />{st}</span>)}</div>
    </Card> : <>
    <Toolbar>
      <SearchInput value={q} onChange={setQ} placeholder="Search company, contact, phone…" />
      {founder && <Select value={owner} onChange={setOwner} options={owners} label="Owner" />}
      <Select value={source} onChange={setSource} options={sources} label="Source" />
      <Button variant="ghost" icon={Filter} onClick={() => toast('Saved filter “Hot leads > 75” applied')}>More filters</Button>
      <div className="spacer" />
      <Segmented options={[{ key: 'board', label: 'Board', icon: Columns3 }, { key: 'table', label: 'Table', icon: LayoutList }]} value={view} onChange={setView} label="View" />
    </Toolbar>
    {view === 'board' ? <div className="board" role="list" aria-label="Lead pipeline">
      {allStages.map((st) => {
        const items = filtered.filter((l) => l.stage === st);
        return <section key={st} role="listitem" aria-label={`${st}, ${items.length} leads`} className={cx('board-col', stageTone(st), drag && over === st && 'drop-target')}
          onDragOver={(e) => { e.preventDefault(); if (over !== st) setOver(st); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
          onDrop={() => { if (drag) void move(drag, st); setDrag(null); setOver(null); }}>
          <header><i className="stage-dot" /><span className="col-name">{st}</span><span className="col-count">{items.length}</span><span className="col-sum">{moneyShort(items.reduce((a, l) => a + l.value, 0))}</span></header>
          <div className="col-body">
            {items.map((l) => {
              const due = l.nextFollowUp !== '—' && !['Lost', 'Converted'].includes(l.stage) ? (l.nextFollowUp < today ? 'overdue' : l.nextFollowUp === today ? 'due' : '') : '';
              return <article key={l.id} className={cx('board-card', drag === l.id && 'dragging')} draggable onDragStart={() => setDrag(l.id)} onDragEnd={() => { setDrag(null); setOver(null); }}
                onClick={() => setOpen(l)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(l)}>
                <div className="bc-top"><span className="bc-title"><b>{l.company}</b><small>{l.contact ? l.contact + ' · ' : ''}{l.service}</small></span><span className={scoreClass(l.score)} title="Lead score">{l.score}</span></div>
                <span className="bc-value">{money(l.value)}</span>
                <div className="bc-foot"><span className="row gap-6"><Avatar name={l.owner} size={18} /><small className="muted">{l.owner.split(' ')[0]}</small></span>
                  {l.nextFollowUp !== '—' && <span className={cx('fu-chip', due)}><CalendarClock size={11} />{due === 'overdue' ? 'Overdue · ' : ''}{fmtDate(l.nextFollowUp)}</span>}</div>
              </article>;
            })}
            {!items.length && <p className="col-empty">{drag ? 'Drop here' : 'No leads'}</p>}
          </div>
        </section>;
      })}
    </div> : <Card flush>
      <DataTable rows={filtered} onRowClick={setOpen} selected={open?.id} empty={<EmptyState title="No leads match" body="Clear filters or add a new lead." action={<Button onClick={() => { setQ(''); setOwner('All owners'); setSource('All sources'); }}>Clear filters</Button>} />} columns={[
        { key: 'c', header: 'Company', render: (l) => <span className="cell-main"><b>{l.company}</b><small>{l.contact} · {l.city}</small></span>, sort: (l) => l.company },
        { key: 'sv', header: 'Service', render: (l) => l.service },
        { key: 'st', header: 'Stage', render: (l) => <Badge>{l.stage}</Badge>, sort: (l) => allStages.indexOf(l.stage) },
        { key: 'st2', header: '', render: (l) => <i className={cx('stage-dot', stageTone(l.stage))} />, width: 20 },
        { key: 'sc', header: 'Score', render: (l) => <span className={scoreClass(l.score)}>{l.score}</span>, sort: (l) => l.score, align: 'center' },
        { key: 'v', header: 'Value', render: (l) => money(l.value), sort: (l) => l.value, align: 'right' },
        { key: 'src', header: 'Source', render: (l) => <span className="muted">{l.source}</span> },
        { key: 'o', header: 'Owner', render: (l) => <span className="row gap-6"><Avatar name={l.owner} size={18} />{l.owner.split(' ')[0]}</span> },
        { key: 'n', header: 'Next follow-up', render: (l) => l.nextFollowUp === '—' ? '—' : fmtDate(l.nextFollowUp), sort: (l) => l.nextFollowUp, align: 'right' },
      ]} />
    </Card>}
    </>}

    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open?.company} actions={<Button size="sm" icon={FilePlus2} onClick={() => go('quote-builder', open?.id)}>Quote</Button>}>
      {open && <LeadDetail lead={open} onStage={(s) => void move(open.id, s)} />}
    </Drawer>
    <NewLeadModal open={creating} services={services} onClose={() => setCreating(false)} onCreate={async (l) => {
      const saved = await create({ company: l.company, contact: l.contact, phone: l.phone, email: l.email, city: l.city, source: l.source, service: l.service, value: l.value, nextFollowUp: l.nextFollowUp }, l);
      if (saved) { setCreating(false); toast(live ? 'Lead created' : 'Lead created in the sample workspace'); }
    }} owner={me.name} existing={rows} />
    <Modal open={importing} onClose={() => setImporting(false)} title="Import leads" wide footer={<><Button onClick={() => setImporting(false)}>Cancel</Button><Button variant="primary" onClick={() => { setImporting(false); toast('Imported 18 leads · 2 duplicates skipped'); }}>Import 18 leads</Button></>}>
      <div className="dropzone"><Upload size={18} /><b>Drop a .csv or .xlsx file</b><small>Columns are matched automatically. Max 5,000 rows.</small></div>
      <h4 className="mt-16">Preview · leads_dec.xlsx</h4>
      <DataTable dense rows={[
        { id: '1', company: 'Kolkata Bakers', phone: '+91 98300 12345', status: 'Ready' }, { id: '2', company: 'Spice Route Restaurants', phone: '+91 98123 45670', status: 'Duplicate of L-1040' },
        { id: '3', company: 'Riverside Hostel', phone: '+91 90070 55511', status: 'Ready' }, { id: '4', company: 'Mehta Hardware', phone: '+91 98134 61493', status: 'Duplicate of L-1047' },
      ]} columns={[{ key: 'c', header: 'Company', render: (r) => r.company }, { key: 'p', header: 'Phone', render: (r) => r.phone }, { key: 's', header: 'Check', render: (r) => <Badge tone={r.status === 'Ready' ? 'green' : 'amber'}>{r.status}</Badge> }]} />
    </Modal>
  </div>;
}

function LeadDetail({ lead, onStage }: { lead: Lead; onStage: (s: Stage) => void }) {
  const [tab, setTab] = useState<'Overview' | 'Activity' | 'Requirements'>('Overview');
  return <>
    <div className="row gap-8 mb-12"><Badge>{lead.stage}</Badge><span className={'score ' + (lead.score >= 75 ? 'hot' : lead.score >= 55 ? 'warm' : 'cold')}>Score {lead.score}</span><code className="muted">{lead.id}</code></div>
    <Tabs tabs={['Overview', 'Activity', 'Requirements'] as const} value={tab} onChange={setTab} />
    {tab === 'Overview' && <>
      <Props items={[['Contact', lead.contact], ['Phone', <a key="p" href={'tel:' + lead.phone}>{lead.phone}</a>], ['Email', lead.email], ['City', lead.city], ['Service', lead.service], ['Value', money(lead.value)], ['Source', lead.source], ['Owner', lead.owner], ['Next follow-up', lead.nextFollowUp === '—' ? '—' : fmtDate(lead.nextFollowUp)], ['Created', fmtDate(lead.created)]]} />
      {lead.lostReason && <p className="callout red">Lost: {lead.lostReason}</p>}
      <Field label="Move to stage"><Select value={lead.stage} onChange={(v) => onStage(v as Stage)} options={allStages} /></Field>
      <div className="row gap-8 mt-12"><Button icon={Phone} onClick={() => toast('Call logged · 4 min')}>Log call</Button><Button icon={Mail} onClick={() => toast('Email draft opened')}>Email</Button></div>
    </>}
    {tab === 'Activity' && <ul className="timeline"><li><b>Created</b><p>Lead captured from {lead.source}.</p><small>{fmtDate(lead.created)}</small></li></ul>}
    {tab === 'Requirements' && <div className="prose">{(lead as Lead & { notes?: string }).notes ? <p style={{ whiteSpace: 'pre-wrap' }}>{(lead as Lead & { notes?: string }).notes}</p> : <p className="muted">No requirements recorded yet.</p>}</div>}
  </>;
}

function NewLeadModal({ open, onClose, onCreate, owner, existing, services }: { open: boolean; onClose: () => void; onCreate: (l: Lead) => void; owner: string; existing: Lead[]; services: Service[] }) {
  const [f, setF] = useState({ company: '', contact: '', phone: '', email: '', city: 'Kolkata', source: 'Referral', service: services[0]?.category ?? 'Website development', value: '' });
  const dup = f.company.length > 2 && existing.find((l) => l.company.toLowerCase().includes(f.company.toLowerCase()) || (f.phone.length > 6 && l.phone.replace(/\D/g, '').endsWith(f.phone.replace(/\D/g, '').slice(-6))));
  const valid = f.company.trim() && f.contact.trim() && /^[+\d][\d\s-]{7,}$/.test(f.phone);
  return <Modal open={open} onClose={onClose} title="New lead" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => onCreate({
    id: 'L-' + Math.floor(1100 + Math.random() * 800), company: f.company, contact: f.contact, phone: f.phone, email: f.email, city: f.city, source: f.source, service: f.service,
    value: Math.round(Number(f.value || 0) * 100), score: 50, stage: 'New Lead', owner, nextFollowUp: new Date(Date.now() + 864e5).toISOString().slice(0, 10), created: new Date().toISOString().slice(0, 10),
  })}>Create lead</Button></>}>
    <div className="form-grid">
      <Field label="Company *"><input className="input" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} autoFocus /></Field>
      <Field label="Contact person *"><input className="input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
      <Field label="Phone *" hint="Used for duplicate detection"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91 98xxx xxxxx" /></Field>
      <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="City"><input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
      <Field label="Source"><Select value={f.source} onChange={(v) => setF({ ...f, source: v })} options={['Referral', 'Instagram', 'Meta Ads', 'Google Ads', 'Website form', 'Walk-in', 'Cold call', 'LinkedIn', 'Trade show']} /></Field>
      <Field label="Service interest"><Select value={f.service} onChange={(v) => setF({ ...f, service: v })} options={[...new Set([f.service, ...services.map((s) => s.category)])]} /></Field>
      <Field label="Estimated value (₹)"><input className="input" inputMode="numeric" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value.replace(/[^\d]/g, '') })} /></Field>
    </div>
    {dup && <p className="callout amber">Possible duplicate: <b>{dup.company}</b> (owned by {dup.owner}).</p>}
  </Modal>;
}

/* ───────────────────────── Customers ───────────────────────── */
export function Customers({ param }: { param?: string }) {
  const go = useNav((s) => s.go);
  const { rows: customers, create, error } = useRecords<Customer>('customers', seedCustomers);
  const quotations = useRecords<Quotation & { customerId?: string }>('quotations', seedQuotations).rows;
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(param);
  const open = customers.find((c) => c.id === openId);
  const setOpen = (c?: Customer) => setOpenId(c?.id);
  const rows = customers.filter((c) => (status === 'All' || c.status === status) && (!q || (c.name + c.contact + c.city + c.gstin).toLowerCase().includes(q.toLowerCase())));
  return <div className="page">
    <PageHeader eyebrow="SALES" title="Customers" subtitle={`${customers.length} accounts · ${moneyShort(customers.reduce((a, c) => a + c.outstanding, 0))} outstanding`} actions={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Add customer</Button>} />
    {error && <p className="callout red">{error}</p>}
    <NewCustomerModal open={adding} onClose={() => setAdding(false)} onCreate={async (c) => {
      const saved = await create(c, { lifetime: 0, outstanding: 0, services: [], since: new Date().toISOString().slice(0, 10), status: 'Active', gstin: (c.gstin as string) || '—' } as Partial<Customer>);
      if (saved) { setAdding(false); toast('Customer added'); }
    }} />
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search name, GSTIN, city…" /><Segmented options={[{ key: 'All', label: 'All' }, { key: 'Active', label: 'Active' }, { key: 'Onboarding', label: 'Onboarding' }, { key: 'Inactive', label: 'Inactive' }]} value={status} onChange={setStatus} /></Toolbar>
    <Card flush><DataTable rows={rows} onRowClick={setOpen} selected={open?.id} columns={[
      { key: 'n', header: 'Customer', render: (c) => <span className="row gap-8"><Avatar name={c.name} size={26} /><span className="cell-main"><b>{c.name}</b><small>{c.contact}</small></span></span>, sort: (c) => c.name },
      { key: 'city', header: 'City', render: (c) => c.city },
      { key: 'sv', header: 'Services', render: (c) => <span className="chips">{(c.services ?? []).map((s) => <span key={s} className="chip">{s}</span>)}</span> },
      { key: 'lt', header: 'Lifetime value', render: (c) => money(c.lifetime), align: 'right', sort: (c) => c.lifetime },
      { key: 'o', header: 'Outstanding', render: (c) => c.outstanding ? <span className="text-amber">{money(c.outstanding)}</span> : '—', align: 'right', sort: (c) => c.outstanding },
      { key: 's', header: 'Status', render: (c) => <Badge>{c.status}</Badge> },
    ]} /></Card>
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={open?.name}>
      {open && <>
        <Props items={[['Customer ID', open.id], ['Contact', open.contact], ['Email', open.email], ['Phone', open.phone], ['GSTIN', <code key="g">{open.gstin}</code>], ['City', open.city], ['Customer since', fmtDate(open.since)], ['Lifetime value', money(open.lifetime)], ['Outstanding', money(open.outstanding)]]} />
        <h4>Documents</h4>
        <ul className="list">{quotations.filter((x) => (x.customerId ? x.customerId === open.id : x.customer === open.name)).map((x) => <li key={x.id} className="list-row clickable" onClick={() => go('quote-pdf', x.id)}><span className="list-main"><b>{x.number}</b><small>Quotation · {fmtDate(x.issued)}</small></span><Badge>{x.status}</Badge></li>)}
          <li className="list-row"><span className="list-main"><b>Conversion history</b><small>Lead → Quotation → Agreement → Payment</small></span></li></ul>
        <div className="row gap-8 mt-12"><Button icon={FilePlus2} onClick={() => go('quote-builder')}>New quotation</Button><Button onClick={() => go('invoices')}>Invoices</Button></div>
      </>}
    </Drawer>
  </div>;
}

/* ───────────────────────── Service catalogue ───────────────────────── */
export function Catalogue() {
  const me = useMember();
  const founder = isFounder(me.role);
  const { rows: services, create, update, error } = useRecords<Service & { slug?: string; published?: boolean; showPrice?: boolean; summary?: string | null }>('services', seedServices);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All categories');
  const [edit, setEdit] = useState<ServiceDraft | undefined>();
  const cats = ['All categories', ...new Set(services.map((s) => s.category))];
  const rows = useMemo(() => services.filter((s) => (cat === 'All categories' || s.category === cat) && (!q || s.name.toLowerCase().includes(q.toLowerCase()))), [services, q, cat]);
  const saveService = async () => {
    if (!edit) return;
    const data = {
      name: edit.name.trim(), category: edit.category.trim(), billing: edit.billing, tax: Number(edit.tax), price: toPaise(edit.price), minPrice: toPaise(edit.minPrice),
      deliverables: edit.deliverables.split('\n').map((d) => d.trim()).filter(Boolean), active: edit.active, published: edit.published, showPrice: edit.showPrice, summary: edit.summary.trim() || null,
    };
    if (data.minPrice > data.price) return toast('Minimum price cannot be above the list price');
    const existing = services.find((s) => s.id === edit.id);
    const saved = existing
      ? await update(existing, { ...data, version: bumpVersion(existing.version) })
      : await create({ ...data, slug: slugify(edit.name), version: 'v1' });
    if (saved) { setEdit(undefined); toast(existing ? 'Saved as a new price version — existing quotations keep their prices' : 'Service added'); }
  };
  const myLimit = staff.find((s) => s.name === me.name)?.discountLimit ?? 0;
  return <div className="page">
    <PageHeader eyebrow="SALES" title="Service catalogue" subtitle={founder ? 'Founder-controlled pricing · changes create a new price version' : `Read-only · your discount limit is ${myLimit}%`}
      actions={founder ? <Button variant="primary" icon={Plus} onClick={() => setEdit(draftOf())}>Add service</Button> : <Badge tone="neutral"><Lock size={11} /> Pricing managed by founders</Badge>} />
    {error && <p className="callout red">{error}</p>}
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search services…" /><Select value={cat} onChange={setCat} options={cats} /></Toolbar>
    <Card flush><DataTable rows={rows} columns={[
      { key: 'n', header: 'Service', render: (s) => <span className="cell-main"><b>{s.name}</b><small>{s.deliverables.join(' · ')}</small></span>, sort: (s) => s.name },
      { key: 'c', header: 'Category', render: (s) => <span className="muted">{s.category}</span> },
      { key: 'b', header: 'Billing', render: (s) => <span className="chip">{s.billing}</span> },
      { key: 'p', header: 'List price', render: (s) => money(s.price), align: 'right', sort: (s) => s.price },
      { key: 'm', header: 'Minimum', render: (s) => founder ? money(s.minPrice) : '•••', align: 'right' },
      { key: 't', header: 'GST', render: (s) => s.tax + '%', align: 'right' },
      { key: 'v', header: 'Version', render: (s) => <code>{s.version}</code> },
      { key: 's', header: 'Status', render: (s) => <Badge>{s.active ? 'Active' : 'Inactive'}</Badge> },
      { key: 'w', header: 'Website', render: (s) => s.published ? <Badge tone="green">Published</Badge> : <span className="muted">—</span> },
      ...(founder ? [{ key: 'e', header: '', render: (s: Service) => <Button size="sm" variant="ghost" icon={Pencil} aria-label={'Edit ' + s.name} onClick={(e) => { e.stopPropagation(); setEdit(draftOf(s)); }} /> }] : []),
    ]} /></Card>
    <Modal open={!!edit} onClose={() => setEdit(undefined)} title={edit?.id ? 'Edit pricing · ' + edit.name : 'Add service'} footer={<><Button onClick={() => setEdit(undefined)}>Cancel</Button><Button variant="primary" disabled={!edit?.name.trim() || !edit?.category.trim()} onClick={() => void saveService()}>{edit?.id ? 'Save new version' : 'Add service'}</Button></>}>
      {edit && <div className="form-grid">
        <Field label="Service name" wide><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus /></Field>
        <Field label="Category"><input className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></Field>
        <Field label="Billing"><Select value={edit.billing} onChange={(v) => setEdit({ ...edit, billing: v as Service['billing'] })} options={['One-time', 'Monthly', 'Annual']} /></Field>
        <Field label="GST %"><Select value={String(edit.tax)} onChange={(v) => setEdit({ ...edit, tax: v })} options={['0', '5', '12', '18', '28']} /></Field>
        <Field label="List price (₹)"><input className="input" inputMode="decimal" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></Field>
        <Field label="Minimum selling price (₹)" hint="Below this needs approval"><input className="input" inputMode="decimal" value={edit.minPrice} onChange={(e) => setEdit({ ...edit, minPrice: e.target.value })} /></Field>
        <Field label="Deliverables" hint="One per line" wide><textarea className="input" rows={3} value={edit.deliverables} onChange={(e) => setEdit({ ...edit, deliverables: e.target.value })} /></Field>
        <Field label="Website summary" hint="Shown on ascelstack.com when published" wide><textarea className="input" rows={2} value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} /></Field>
        <label className="row gap-6"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active for quotations</label>
        <label className="row gap-6"><input type="checkbox" checked={edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked })} /> Publish on website</label>
        <label className="row gap-6"><input type="checkbox" checked={edit.showPrice} onChange={(e) => setEdit({ ...edit, showPrice: e.target.checked })} /> Show price on website</label>
      </div>}
    </Modal>
  </div>;
}

type ServiceDraft = { id?: string; name: string; category: string; billing: Service['billing']; tax: string; price: string; minPrice: string; deliverables: string; active: boolean; published: boolean; showPrice: boolean; summary: string };
function draftOf(s?: Service & { published?: boolean; showPrice?: boolean; summary?: string | null }): ServiceDraft {
  return s ? { id: s.id, name: s.name, category: s.category, billing: s.billing, tax: String(s.tax), price: String(s.price / 100), minPrice: String(s.minPrice / 100), deliverables: s.deliverables.join('\n'), active: s.active, published: !!s.published, showPrice: !!s.showPrice, summary: s.summary ?? '' }
    : { name: '', category: 'Custom services', billing: 'One-time', tax: '18', price: '', minPrice: '', deliverables: '', active: true, published: false, showPrice: false, summary: '' };
}
const bumpVersion = (v: string) => 'v' + ((Number(v.replace(/\D/g, '')) || 1) + 1);
const slugify = (value: string) => (value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'service') + '-' + Math.random().toString(36).slice(2, 6);

function NewCustomerModal({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (c: Record<string, unknown>) => void }) {
  const [f, setF] = useState({ name: '', contact: '', email: '', phone: '', gstin: '', city: '', address: '' });
  const gstinValid = !f.gstin || /^[0-9]{2}[A-Z0-9]{13}$/.test(f.gstin.toUpperCase());
  return <Modal open={open} onClose={onClose} title="Add customer" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.name.trim() || !gstinValid} onClick={() => onCreate({ ...f, gstin: f.gstin.toUpperCase(), status: 'Onboarding' })}>Add customer</Button></>}>
    <div className="form-grid">
      <Field label="Business name *" wide><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
      <Field label="Contact person"><input className="input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
      <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="GSTIN" hint={gstinValid ? 'Sets the place of supply for GST' : '15 characters, e.g. 19AAGCL5521K1Z2'}><input className="input" value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value })} /></Field>
      <Field label="City"><input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
      <Field label="Billing address" wide><textarea className="input" rows={2} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
    </div>
  </Modal>;
}
