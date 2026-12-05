import { useMemo, useState } from 'react';
import {
  ArrowLeft, Copy, Download, FilePlus2, FileSignature, GitCompare, History, Lock, Mail, MessageCircle, Pencil, Plus, Printer, Send, ShieldAlert, Trash2, Upload,
} from 'lucide-react';
import { agreementTemplates, agreements as seedAgreements, customers as seedCustomers, leads as seedLeads, quotations as seedQuotations, quoteStatuses, services as seedServices, staff, type Agreement, type Customer, type Lead, type Quotation, type Service } from '../data';
import { useRecords } from '../workspace';
import { fmtDate, money, moneyShort, pct } from '../format';
import { useMember } from '../session';
import { isFounder, useNav } from '../store';
import { Badge, Button, Card, DataTable, Field, Kpi, Modal, PageHeader, SearchInput, Segmented, Select, Tabs, Toolbar, cx, toast } from '../ui';

/* ───────────────────────── Quotation model (integer paise) ───────────────────────── */
type Line = { id: string; serviceId?: string; name: string; desc: string; qty: number; unit: number; discount: number; tax: number; billing: string; minPrice: number };
type LiveQuotation = Quotation & { customerId?: string; items?: { serviceId?: string; name: string; description?: string; qty: number; unit: number; tax: number }[]; notes?: string | null; subtotal?: number; discountAmount?: number; cgst?: number; sgst?: number; igst?: number; rev?: number };
type LiveCustomer = Customer & { address?: string | null; stateCode?: string | null };
type ServerTotals = { sub: number; disc: number; cgst: number; sgst: number; igst: number; total: number };
type Draft = { customerId?: string; customer: string; gstin: string; address: string; validity: number; overall: number; notes: string; timeline: string; milestones: { label: string; pct: number }[]; lines: Line[] };

const company = { name: 'AscelStack Technologies Pvt. Ltd.', gstin: '19AAKCA6251B1ZQ', address: 'Plot 14, Sector V, Salt Lake, Kolkata 700091, West Bengal', email: 'hello@ascelstack.com', phone: '+91 33 4000 6251', web: 'ascelstack.com' };
const terms = ['Prices are in Indian Rupees and exclusive of GST unless stated.', 'Work begins after the first milestone payment is received.', 'Recurring services are billed in advance and auto-renew unless cancelled with 30 days’ notice.', 'Scope changes after approval are quoted separately.', 'This quotation is valid for the period stated above.'];

const lineFrom = (sid: string, qty = 1, services: Service[] = seedServices): Line => {
  const s = services.find((x) => x.id === sid)!;
  return { id: crypto.randomUUID(), serviceId: s.id, name: s.name, desc: s.deliverables.join(', '), qty, unit: s.price, discount: 0, tax: s.tax, billing: s.billing, minPrice: s.minPrice };
};

const sampleDraft = (customer = 'Spice Route Restaurants'): Draft => ({
  customer, gstin: '19AAFCS4412N1Z8', address: '22 Park Street, Kolkata 700016, West Bengal', validity: 15, overall: 5,
  notes: 'Includes on-site installation at three outlets and two staff training sessions.', timeline: '4 weeks from advance payment',
  milestones: [{ label: 'Advance on acceptance', pct: 50 }, { label: 'On go-live', pct: 40 }, { label: '30 days after go-live', pct: 10 }],
  lines: [{ ...lineFrom('SV-05', 3), discount: 10 }, lineFrom('SV-06', 3), { ...lineFrom('SV-01'), discount: 5 }, lineFrom('SV-07', 3)],
});

function totals(d: Draft) {
  const rows = d.lines.map((l) => { const gross = l.qty * l.unit; const disc = pct(gross, l.discount); return { ...l, gross, disc, net: gross - disc }; });
  const sub = rows.reduce((a, r) => a + r.gross, 0);
  const lineDisc = rows.reduce((a, r) => a + r.disc, 0);
  const afterLine = sub - lineDisc;
  const overall = pct(afterLine, d.overall);
  const taxable = afterLine - overall;
  const tax = rows.reduce((a, r) => a + Math.round((r.net * (100 - d.overall) * r.tax) / 10000), 0);
  const total = taxable + tax;
  const effective = sub ? Math.round(((lineDisc + overall) / sub) * 1000) / 10 : 0;
  const belowMin = rows.filter((r) => r.serviceId && Math.round((r.net * (100 - d.overall)) / 100 / r.qty) < r.minPrice);
  const recurring = rows.filter((r) => r.billing !== 'One-time').reduce((a, r) => a + r.net, 0);
  return { rows, sub, lineDisc, overall, taxable, tax, total, effective, belowMin, recurring, intra: d.gstin.startsWith('19') };
}

/* ───────────────────────── A4 document ───────────────────────── */
function QuoteDoc({ d, number, status, version, server, issuedOn }: { d: Draft; number: string; status: string; version: number; server?: ServerTotals; issuedOn?: string }) {
  const t = totals(d);
  const issued = issuedOn && issuedOn !== '—' ? fmtDate(issuedOn) : fmtDate(new Date().toISOString().slice(0, 10));
  if (server) Object.assign(t, { sub: server.sub, lineDisc: 0, overall: server.disc, taxable: server.sub - server.disc, tax: server.cgst + server.sgst + server.igst, total: server.total, intra: server.igst === 0 });
  return <div className="a4">
    <header className="doc-head">
      <div className="doc-brand"><img src="/brand/mark.svg" alt="" /><div><b>AscelStack</b><small>{company.web}</small></div></div>
      <div className="doc-title"><h2>Quotation</h2><p>{number}</p><p>Version {version} · {status}</p></div>
    </header>
    <div className="doc-parties">
      <div><small>FROM</small><b>{company.name}</b><p>{company.address}</p><p>GSTIN {company.gstin}</p><p>{company.email} · {company.phone}</p></div>
      <div><small>PREPARED FOR</small><b>{d.customer}</b><p>{d.address}</p>{d.gstin && <p>GSTIN {d.gstin}</p>}</div>
      <div className="doc-meta"><div><small>Issued</small><b>{issued}</b></div><div><small>Valid until</small><b>{d.validity} days</b></div><div><small>Delivery</small><b>{d.timeline}</b></div></div>
    </div>
    <table className="doc-table">
      <thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Rate</th><th>Disc.</th><th>Amount</th></tr></thead>
      <tbody>{t.rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td><b>{r.name}</b><small>{r.desc}{r.billing !== 'One-time' && ` · billed ${r.billing.toLowerCase()}`}</small></td><td>{r.qty}</td><td>{money(r.unit, true)}</td><td>{r.discount ? r.discount + '%' : '—'}</td><td>{money(r.net, true)}</td></tr>)}</tbody>
    </table>
    <div className="doc-sum">
      <div className="doc-milestones"><small>PAYMENT MILESTONES</small>{d.milestones.map((m) => <div key={m.label} className="row between"><span>{m.label}</span><span>{m.pct}% · {money(pct(t.total, m.pct), true)}</span></div>)}</div>
      <dl>
        <div><dt>Subtotal</dt><dd>{money(t.sub, true)}</dd></div>
        {t.lineDisc > 0 && <div><dt>Item discounts</dt><dd>−{money(t.lineDisc, true)}</dd></div>}
        {t.overall > 0 && <div><dt>Overall discount ({d.overall}%)</dt><dd>−{money(t.overall, true)}</dd></div>}
        <div><dt>Taxable value</dt><dd>{money(t.taxable, true)}</dd></div>
        {t.intra ? <><div><dt>CGST 9%</dt><dd>{money(Math.floor(t.tax / 2), true)}</dd></div><div><dt>SGST 9%</dt><dd>{money(t.tax - Math.floor(t.tax / 2), true)}</dd></div></> : <div><dt>IGST 18%</dt><dd>{money(t.tax, true)}</dd></div>}
        <div className="grand"><dt>Total</dt><dd>{money(t.total, true)}</dd></div>
      </dl>
    </div>
    {d.notes && <div className="doc-notes"><small>NOTES</small><p>{d.notes}</p></div>}
    <div className="doc-terms"><small>TERMS & CONDITIONS</small><ol>{terms.map((x) => <li key={x}>{x}</li>)}</ol></div>
    <footer className="doc-sign"><div><span /><small>For {company.name}<br />Authorised signatory</small></div><div><span /><small>Accepted by {d.customer}<br />Name, signature & date</small></div></footer>
    <p className="doc-foot">{company.name} · {company.web} · Page 1 of 1</p>
  </div>;
}

/* ───────────────────────── Quotations list ───────────────────────── */
export function Quotations() {
  const me = useMember();
  const go = useNav((s) => s.go);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const { rows: quotations, error } = useRecords<Quotation>('quotations', seedQuotations);
  const mine = isFounder(me.role) ? quotations : quotations.filter((x) => x.owner === me.name);
  const decided = mine.filter((x) => ['Accepted', 'Converted', 'Rejected'].includes(x.status));
  const acceptance = decided.length ? Math.round((decided.filter((x) => x.status !== 'Rejected').length / decided.length) * 100) + '%' : '—';
  const rows = mine.filter((x) => (status === 'All' || x.status === status) && (!q || (x.number + x.customer).toLowerCase().includes(q.toLowerCase())));
  const count = (s: string) => mine.filter((x) => x.status === s).length;
  return <div className="page">
    <PageHeader eyebrow="SALES" title="Quotations" subtitle="Official numbers are assigned by the server when a draft is issued" actions={<Button variant="primary" icon={FilePlus2} onClick={() => go('quote-builder')} kbd="⇧⌘N">New quotation</Button>} />
    <div className="kpis compact">
      <Kpi label="Open value" value={moneyShort(mine.filter((x) => ['Sent', 'Approved', 'Pending Approval'].includes(x.status)).reduce((a, x) => a + x.total, 0))} />
      <Kpi label="Awaiting approval" value={count('Pending Approval')} /><Kpi label="Acceptance rate" value={acceptance} /><Kpi label="Drafts" value={count('Draft')} />
    </div>
    {error && <p className="callout red">{error}</p>}
    <Tabs tabs={[{ key: 'All', label: 'All', count: mine.length }, ...quoteStatuses.filter((s) => count(s)).map((s) => ({ key: s, label: s, count: count(s) }))]} value={status} onChange={setStatus} />
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search number or customer…" /></Toolbar>
    <Card flush><DataTable rows={rows} onRowClick={(x) => go('quote-pdf', x.id)} columns={[
      { key: 'n', header: 'Number', render: (x) => <code>{x.number}</code>, sort: (x) => x.number },
      { key: 'c', header: 'Customer', render: (x) => <b>{x.customer}</b>, sort: (x) => x.customer },
      { key: 'o', header: 'Owner', render: (x) => x.owner },
      { key: 'v', header: 'Ver.', render: (x) => 'v' + x.version, align: 'center' },
      { key: 'd', header: 'Discount', render: (x) => x.discount ? x.discount + '%' : '—', align: 'right' },
      { key: 't', header: 'Total', render: (x) => money(x.total), align: 'right', sort: (x) => x.total },
      { key: 'i', header: 'Issued', render: (x) => fmtDate(x.issued), sort: (x) => x.issued },
      { key: 'vu', header: 'Valid until', render: (x) => fmtDate(x.validUntil) },
      { key: 's', header: 'Status', render: (x) => <Badge>{x.status}</Badge> },
    ]} /></Card>
  </div>;
}

/* ───────────────────────── Quotation builder ───────────────────────── */
export function QuoteBuilder({ param }: { param?: string }) {
  const me = useMember();
  const go = useNav((s) => s.go);
  const quotes = useRecords<LiveQuotation>('quotations', seedQuotations);
  const leads = useRecords<Lead & { customerId?: string | null }>('leads', seedLeads).rows;
  const customers = useRecords<LiveCustomer>('customers', seedCustomers).rows;
  const services = useRecords<Service>('services', seedServices).rows;
  const live = quotes.live;
  const lead = leads.find((l) => l.id === param);
  const [d, setD] = useState<Draft>(() => live
    ? { customer: '', gstin: '', address: '', validity: 15, overall: 0, notes: '', timeline: '', milestones: [{ label: 'Advance on acceptance', pct: 50 }, { label: 'On delivery', pct: 50 }], lines: [] }
    : sampleDraft(lead?.company));
  const [saving, setSaving] = useState(false);
  const chooseCustomer = (name: string) => {
    const c = customers.find((x) => x.name === name);
    setD({ ...d, customer: name, customerId: c?.id, gstin: c && c.gstin !== '—' ? c.gstin : d.gstin, address: c?.address ?? d.address });
  };
  if (live && lead && !d.customer && lead.customerId) {
    const c = customers.find((x) => x.id === lead.customerId);
    if (c) setD({ ...d, customer: c.name, customerId: c.id, gstin: c.gstin !== '—' ? c.gstin : '', address: c.address ?? '' });
  }
  const save = async (issue: boolean) => {
    if (!live) { toast(issue ? (needsApproval ? 'Submitted for founder approval' : 'Issued as ASC-Q-2026-0149') : 'Draft saved'); go('quotations'); return; }
    if (!d.customerId) return toast('Choose a customer. Leads must be added as customers before quoting.');
    if (!d.lines.length) return toast('Add at least one item');
    setSaving(true);
    const notes = [d.notes, d.timeline && 'Delivery: ' + d.timeline, d.milestones.length ? 'Milestones: ' + d.milestones.map((m) => `${m.label} ${m.pct}%`).join(', ') : ''].filter(Boolean).join('\n');
    const saved = await quotes.create({
      customerId: d.customerId, leadId: lead?.id ?? null, discount: d.overall, notes: notes.slice(0, 4000), status: issue ? 'Sent' : 'Draft',
      items: d.lines.map((l) => ({ ...(l.serviceId ? { serviceId: l.serviceId } : {}), name: l.name.slice(0, 160) || 'Item', ...(l.desc ? { description: l.desc.slice(0, 500) } : {}), qty: l.qty, unit: l.unit - pct(l.unit, l.discount), tax: l.tax })),
    });
    setSaving(false);
    if (!saved) return;
    toast(saved.status === 'Pending Approval' ? `${saved.number} sent to the Approval center` : saved.status === 'Sent' ? `Issued ${saved.number}` : `Draft ${saved.number} saved`);
    go('quote-pdf', saved.id);
  };
  const [preview, setPreview] = useState(true);
  const t = totals(d);
  const limit = isFounder(me.role) ? 100 : staff.find((s) => s.name === me.name)?.discountLimit ?? 0;
  const needsApproval = t.effective > limit || t.belowMin.length > 0;
  const upd = (id: string, patch: Partial<Line>) => setD({ ...d, lines: d.lines.map((l) => l.id === id ? { ...l, ...patch } : l) });
  const msTotal = d.milestones.reduce((a, m) => a + m.pct, 0);

  return <div className="page page-wide builder-page">
    <PageHeader eyebrow="QUOTATION BUILDER" title={d.customer || 'New quotation'} subtitle="Totals and GST are recalculated by the server · official number assigned on save"
      actions={<><Button icon={ArrowLeft} variant="ghost" onClick={() => go('quotations')}>Quotations</Button><Segmented options={[{ key: 'on', label: 'Live preview' }, { key: 'off', label: 'Editor only' }]} value={preview ? 'on' : 'off'} onChange={(v) => setPreview(v === 'on')} />
        <Button disabled={saving} onClick={() => void save(false)}>Save draft</Button>
        <Button variant="primary" disabled={saving} icon={needsApproval ? ShieldAlert : Send} onClick={() => void save(true)}>{needsApproval ? 'Submit for approval' : 'Issue quotation'}</Button></>} />
    <div className={cx('builder', !preview && 'single')}>
      <div className="builder-form">
        <Card title="Customer">
          <div className="form-grid">
            <Field label="Customer" hint={live && d.customer && !d.customerId ? 'Not a customer yet — add it under Customers first' : undefined}><Select value={d.customer} onChange={chooseCustomer} options={[...new Set([d.customer, ...customers.map((c) => c.name), ...(live ? [] : leads.map((l) => l.company))])].map((x) => ({ value: x, label: x || 'Choose a customer…' }))} /></Field>
            <Field label="GSTIN" hint={d.gstin.startsWith('19') ? 'Intra-state → CGST + SGST' : 'Inter-state → IGST'}><input className="input mono" value={d.gstin} onChange={(e) => setD({ ...d, gstin: e.target.value.toUpperCase() })} maxLength={15} /></Field>
            <Field label="Billing address" wide><input className="input" value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title="Items" actions={<><Select value="" onChange={(v) => v && setD({ ...d, lines: [...d.lines, lineFrom(v, 1, services)] })} options={[{ value: '', label: '+ Add from catalogue' }, ...services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))]} />
          <Button size="sm" icon={Plus} onClick={() => setD({ ...d, lines: [...d.lines, { id: crypto.randomUUID(), name: 'Custom item', desc: '', qty: 1, unit: 0, discount: 0, tax: 18, billing: 'One-time', minPrice: 0 }] })}>Custom</Button></>} flush>
          <div className="lines">
            <div className="line head"><span>Item</span><span>Qty</span><span>Rate (₹)</span><span>Disc %</span><span>Amount</span><span /></div>
            {t.rows.map((l) => <div key={l.id} className={cx('line', t.belowMin.some((b) => b.id === l.id) && 'warn')}>
              <span className="cell-main"><input className="input bare" value={l.name} onChange={(e) => upd(l.id, { name: e.target.value })} aria-label="Item name" /><small>{l.billing}{!l.serviceId && ' · custom — needs approval'}{t.belowMin.some((b) => b.id === l.id) && ' · below minimum price'}</small></span>
              <input className="input num" inputMode="numeric" value={l.qty} onChange={(e) => upd(l.id, { qty: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} aria-label="Quantity" />
              <input className="input num" inputMode="decimal" value={l.unit / 100} onChange={(e) => upd(l.id, { unit: Math.round(Number(e.target.value.replace(/[^\d.]/g, '')) * 100) || 0 })} aria-label="Rate" />
              <input className="input num" inputMode="numeric" value={l.discount} onChange={(e) => upd(l.id, { discount: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} aria-label="Discount" />
              <span className="num">{money(l.net)}</span>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label="Remove item" onClick={() => setD({ ...d, lines: d.lines.filter((x) => x.id !== l.id) })} />
            </div>)}
          </div>
        </Card>
        <Card title="Terms">
          <div className="form-grid">
            <Field label="Overall discount %"><input className="input num" value={d.overall} onChange={(e) => setD({ ...d, overall: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></Field>
            <Field label="Validity (days)"><Select value={String(d.validity)} onChange={(v) => setD({ ...d, validity: Number(v) })} options={['7', '15', '30', '45']} /></Field>
            <Field label="Delivery timeline" wide><input className="input" value={d.timeline} onChange={(e) => setD({ ...d, timeline: e.target.value })} /></Field>
            <Field label="Notes" wide><textarea className="input" rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></Field>
          </div>
          <h4>Payment milestones {msTotal !== 100 && <span className="text-red">· totals {msTotal}% (must be 100%)</span>}</h4>
          {d.milestones.map((m, i) => <div key={i} className="row gap-8 mb-6"><input className="input" value={m.label} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} /><input className="input num w-80" value={m.pct} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => j === i ? { ...x, pct: Number(e.target.value.replace(/\D/g, '')) || 0 } : x) })} /><span className="muted">%</span></div>)}
        </Card>
        <Card title="Summary">
          <dl className="pl">
            <div><dt>Subtotal</dt><dd className="num">{money(t.sub, true)}</dd></div><div><dt>Discounts</dt><dd className="num">−{money(t.lineDisc + t.overall, true)}</dd></div>
            <div><dt>GST</dt><dd className="num">{money(t.tax, true)}</dd></div><div className="strong"><dt>Total</dt><dd className="num">{money(t.total, true)}</dd></div>
            {t.recurring > 0 && <div><dt>Includes recurring</dt><dd className="num">{money(t.recurring)}</dd></div>}
          </dl>
          <p className={cx('callout', needsApproval ? 'amber' : 'green')}>{needsApproval ? <>Effective discount {t.effective}% exceeds your limit of {limit}%{t.belowMin.length ? ' and ' + t.belowMin.length + ' item(s) are below minimum price' : ''}. Issuing will route this to the Approval center.</> : <>Within your pricing rules (effective discount {t.effective}%, limit {limit}%). You can issue without approval.</>}</p>
        </Card>
      </div>
      {preview && <div className="builder-preview"><div className="a4-scale"><QuoteDoc d={d} number="DRAFT" status="Draft" version={1} /></div></div>}
    </div>
  </div>;
}

/* ───────────────────────── Quotation PDF preview ───────────────────────── */
export function QuotePdf({ param }: { param?: string }) {
  const go = useNav((s) => s.go);
  const quotes = useRecords<LiveQuotation>('quotations', seedQuotations);
  const customers = useRecords<LiveCustomer>('customers', seedCustomers).rows;
  const quote = quotes.rows.find((x) => x.id === param) ?? (quotes.live ? undefined : quotes.rows[0]);
  const customer = customers.find((c) => c.id === quote?.customerId);
  const d = useMemo<Draft | undefined>(() => {
    if (!quote) return undefined;
    if (!quote.items) return sampleDraft(quote.customer);
    const notes = quote.notes ?? '';
    return {
      customer: quote.customer, gstin: customer && customer.gstin !== '—' ? customer.gstin : '', address: customer?.address ?? '', validity: 15, overall: Number(quote.discount) || 0,
      notes, timeline: '', milestones: [],
      lines: quote.items.map((item, i) => ({ id: String(i), serviceId: item.serviceId, name: item.name, desc: item.description ?? '', qty: item.qty, unit: item.unit, discount: 0, tax: item.tax, billing: 'One-time', minPrice: 0 })),
    };
  }, [quote, customer]);
  const server = quote?.items ? { sub: quote.subtotal ?? 0, disc: quote.discountAmount ?? 0, cgst: quote.cgst ?? 0, sgst: quote.sgst ?? 0, igst: quote.igst ?? 0, total: quote.total } : undefined;
  const setStatus = async (status: Quotation['status'], message: string) => {
    if (!quote) return;
    const saved = await quotes.update(quote, { status });
    if (saved) toast(saved.status === 'Pending Approval' ? 'This quotation needs approval first — sent to the Approval center' : message);
  };
  const [zoom, setZoom] = useState('fit');
  const [versions, setVersions] = useState(false);
  if (!quote || !d) return <div className="page"><p className="muted">{quotes.loading ? 'Loading quotation…' : quotes.error ?? 'This quotation is not available.'}</p><Button icon={ArrowLeft} onClick={() => go('quotations')}>Quotations</Button></div>;
  return <div className="page page-wide pdf-page">
    <div className="pdf-toolbar">
      <Button variant="ghost" icon={ArrowLeft} onClick={() => go('quotations')}>Back</Button>
      <span className="pdf-title"><b>{quote.number}</b><Badge>{quote.status}</Badge><span className="muted">v{quote.version} · {quote.customer}</span></span>
      <div className="spacer" />
      <Select value={zoom} onChange={setZoom} options={[{ value: 'fit', label: 'Fit width' }, { value: '75', label: '75%' }, { value: '100', label: '100%' }]} />
      <Button icon={History} onClick={() => setVersions(true)}>Versions</Button>
      {!quotes.live && <Button icon={Pencil} onClick={() => go('quote-builder')}>{['Draft', 'Pending Approval'].includes(quote.status) ? 'Edit' : 'Revise'}</Button>}
      {!quotes.live && <Button icon={Copy} onClick={() => toast('Duplicated as new draft')}>Duplicate</Button>}
      <Button icon={Printer} onClick={() => window.print()}>Print</Button>
      <Button icon={Download} onClick={() => toast('PDF saved to Downloads')}>PDF</Button>
      <Button icon={Mail} onClick={() => toast('Email composed with secure PDF link')}>Email</Button>
      <Button icon={MessageCircle} onClick={() => toast('WhatsApp share link copied')}>WhatsApp</Button>
      {quote.status === 'Accepted' ? <Button variant="primary" icon={FileSignature} onClick={() => go('agreement-builder', quote.id)}>Convert to agreement</Button>
        : ['Draft', 'Approved'].includes(quote.status) ? <Button variant="primary" icon={Send} onClick={() => void setStatus('Sent', 'Marked as sent to the customer')}>Mark sent</Button>
        : quote.status === 'Sent' ? <Button variant="primary" onClick={() => void setStatus('Accepted', 'Marked as accepted by customer')}>Mark accepted</Button> : null}
    </div>
    <div className={cx('pdf-canvas', 'zoom-' + zoom)}><QuoteDoc d={d} number={quote.number.startsWith('DRAFT') ? 'DRAFT' : quote.number} status={quote.status} version={quote.version} server={server} issuedOn={quote.issued} /></div>
    <Modal open={versions} onClose={() => setVersions(false)} title="Version history" footer={<Button onClick={() => setVersions(false)}>Close</Button>}>
      <ul className="timeline">{Array.from({ length: quote.version }, (_, i) => quote.version - i).map((v) => <li key={v}><b>Version {v}{v === quote.version && ' · current'}</b><p>{v === 1 ? 'First issue' : 'Revision'}</p><small>{fmtDate(quote.issued)} · {quote.owner}</small>{v !== quote.version && <Button size="sm" variant="ghost" icon={GitCompare} onClick={() => toast('Comparing v' + v + ' with v' + quote.version)}>Compare</Button>}</li>)}</ul>
    </Modal>
  </div>;
}

/* ───────────────────────── Agreements ───────────────────────── */
export function Agreements() {
  const go = useNav((s) => s.go);
  const [status, setStatus] = useState('All');
  const { rows: agreements, error } = useRecords<Agreement>('agreements', seedAgreements);
  const rows = agreements.filter((a) => status === 'All' || a.status === status);
  return <div className="page">
    <PageHeader eyebrow="SALES" title="Agreements" subtitle="Legal templates are drafts until approved by company counsel" actions={<><Button icon={Upload} onClick={() => toast('Signed copy uploaded — stored as scan, not a verified digital signature')}>Upload signed copy</Button><Button variant="primary" icon={FilePlus2} onClick={() => go('agreement-builder')}>New agreement</Button></>} />
    {error && <p className="callout red">{error}</p>}
    <Tabs tabs={['All', 'Draft', 'Pending Signatory', 'Sent', 'Signed', 'Executed']} value={status} onChange={setStatus} />
    <Card flush><DataTable rows={rows} onRowClick={(a) => go('agreement-pdf', a.id)} columns={[
      { key: 'n', header: 'Number', render: (a) => <code>{a.number}</code> },
      { key: 'c', header: 'Customer', render: (a) => <b>{a.customer}</b> },
      { key: 't', header: 'Template', render: (a) => <span className="cell-main">{a.template}<small>Template {a.templateVersion}</small></span> },
      { key: 'v', header: 'Value', render: (a) => a.value ? money(a.value) : '—', align: 'right' },
      { key: 'o', header: 'Prepared by', render: (a) => a.owner },
      { key: 'u', header: 'Updated', render: (a) => fmtDate(a.updated) },
      { key: 's', header: 'Status', render: (a) => <Badge>{a.status}</Badge> },
    ]} /></Card>
    <Card title="Templates" subtitle="Protected clauses can only be edited by founders with legal permission" flush>
      <ul className="list cols-2">{agreementTemplates.map((t, i) => <li key={t} className="list-row clickable" onClick={() => go('agreement-builder')}><FileSignature size={14} className="muted" /><span className="list-main"><b>{t}</b><small>v{1 + (i % 3)}.{i} · {i % 3 === 0 ? 'Counsel approved' : 'Draft — pending counsel review'}</small></span></li>)}</ul>
    </Card>
  </div>;
}

const clauses = [
  { id: 'scope', title: '1. Scope of work', locked: false, body: 'AscelStack will deliver a restaurant management suite (POS, KOT, inventory) and QR table ordering across three outlets, including installation and two training sessions, as detailed in Quotation ASC-Q-2026-0148 v2.' },
  { id: 'deliverables', title: '2. Deliverables & timeline', locked: false, body: 'Go-live within four (4) weeks of receipt of the advance payment. Customer delivery date: 05 January 2027.' },
  { id: 'payment', title: '3. Payment schedule', locked: false, body: '50% on signing, 40% on go-live, 10% thirty days after go-live. Subscriptions are billed monthly in advance.' },
  { id: 'maintenance', title: '4. Maintenance', locked: false, body: 'Bug fixes and security updates are included for the subscription term. Feature requests are quoted separately.' },
  { id: 'confidentiality', title: '5. Confidentiality', locked: true, body: 'Each party shall keep confidential all non-public information received from the other party and use it solely to perform this Agreement.' },
  { id: 'ip', title: '6. Intellectual property', locked: true, body: 'Pre-existing AscelStack software remains AscelStack’s property. The Customer receives a non-exclusive licence for the term. Customer data remains the Customer’s property.' },
  { id: 'cancel', title: '7. Cancellation', locked: true, body: 'Either party may terminate with thirty (30) days’ written notice. Fees for work completed up to termination remain payable.' },
  { id: 'liability', title: '8. Limitation of liability', locked: true, body: 'AscelStack’s aggregate liability shall not exceed the fees paid in the twelve (12) months preceding the claim.' },
  { id: 'dispute', title: '9. Dispute resolution', locked: true, body: 'Disputes shall be resolved by arbitration in Kolkata under the Arbitration and Conciliation Act, 1996.' },
];

function AgreementDoc({ customer, template, body }: { customer: string; template: string; body: Record<string, string> }) {
  return <div className="a4 legal">
    <header className="doc-head"><div className="doc-brand"><img src="/brand/mark.svg" alt="" /><div><b>AscelStack</b><small>{company.web}</small></div></div><div className="doc-title"><h2>{template}</h2><p>DRAFT · Template v2.1</p></div></header>
    <p className="legal-intro">This {template} (“Agreement”) is entered into on ____ December 2026 between <b>{company.name}</b>, {company.address} (“AscelStack”), and <b>{customer}</b> (“Customer”).</p>
    {clauses.map((c) => <section key={c.id}><h4>{c.title}</h4><p>{body[c.id] ?? c.body}</p></section>)}
    <footer className="doc-sign"><div><span /><small>For {company.name}<br />Authorised company signatory</small></div><div><span /><small>For {customer}<br />Authorised signatory</small></div></footer>
    <p className="doc-foot">Draft for review — not legal advice. Execution requires an authorised AscelStack signatory.</p>
  </div>;
}

export function AgreementBuilder({ param }: { param?: string }) {
  const me = useMember();
  const go = useNav((s) => s.go);
  const agreements = useRecords<Agreement>('agreements', seedAgreements);
  const quotations = useRecords<LiveQuotation>('quotations', seedQuotations).rows;
  const customers = useRecords<LiveCustomer>('customers', seedCustomers).rows;
  const fromQuote = quotations.find((x) => x.id === param);
  const [template, setTemplate] = useState('SaaS Subscription Agreement');
  const [customer, setCustomer] = useState(fromQuote?.customer ?? (agreements.live ? '' : 'Spice Route Restaurants'));
  const [body, setBody] = useState<Record<string, string>>({});
  const canEditProtected = isFounder(me.role);
  if (fromQuote && !customer) setCustomer(fromQuote.customer);
  const save = async (status: 'Draft' | 'Pending Signatory') => {
    if (!agreements.live) { toast(status === 'Draft' ? 'Draft saved' : 'Sent to authorised signatory for execution'); go('agreements'); return; }
    const customerId = fromQuote?.customerId ?? customers.find((c) => c.name === customer)?.id;
    if (!customerId) return toast('Choose a customer');
    const saved = await agreements.create({ customerId, quotationId: fromQuote?.id ?? null, template, templateVersion: 'v2.1', value: fromQuote?.total ?? 0, status, body: JSON.stringify(body) });
    if (saved) { toast(status === 'Draft' ? `Draft ${saved.number} saved` : `${saved.number} sent to the authorised signatory`); go('agreement-pdf', saved.id); }
  };
  return <div className="page page-wide builder-page">
    <PageHeader eyebrow="AGREEMENT BUILDER" title={customer} subtitle={fromQuote ? `Imported from ${fromQuote.number}` : 'Details imported from the accepted quotation'}
      actions={<><Button variant="ghost" icon={ArrowLeft} onClick={() => go('agreements')}>Agreements</Button><Button onClick={() => void save('Draft')}>Save draft</Button><Button variant="primary" icon={Send} onClick={() => void save('Pending Signatory')}>Request signatory</Button></>} />
    <div className="builder">
      <div className="builder-form">
        <Card title="Agreement">
          <div className="form-grid">
            <Field label="Template"><Select value={template} onChange={setTemplate} options={agreementTemplates} /></Field>
            <Field label="Customer"><Select value={customer} onChange={setCustomer} options={[...new Set([customer, ...customers.map((c) => c.name)])].map((x) => ({ value: x, label: x || 'Choose a customer…' }))} /></Field>
          </div>
          <p className="callout amber">Templates are drafts until approved by legal counsel. Uploaded signature images are not verified digital signatures.</p>
        </Card>
        <Card title="Clauses" subtitle={canEditProtected ? 'You can edit protected clauses — changes are audited' : 'Protected clauses are locked for staff'}>
          {clauses.map((c) => <div key={c.id} className="clause">
            <div className="row between"><b>{c.title}</b>{c.locked && <Badge tone="neutral"><Lock size={10} /> Protected</Badge>}</div>
            <textarea className="input" rows={3} value={body[c.id] ?? c.body} disabled={c.locked && !canEditProtected} onChange={(e) => setBody({ ...body, [c.id]: e.target.value })} />
          </div>)}
        </Card>
      </div>
      <div className="builder-preview"><div className="a4-scale"><AgreementDoc customer={customer} template={template} body={body} /></div></div>
    </div>
  </div>;
}

export function AgreementPdf({ param }: { param?: string }) {
  const go = useNav((s) => s.go);
  const agreements = useRecords<Agreement & { body?: string | null }>('agreements', seedAgreements);
  const a = agreements.rows.find((x) => x.id === param) ?? (agreements.live ? undefined : agreements.rows[2]);
  const overrides = useMemo<Record<string, string>>(() => { try { return JSON.parse(a?.body || '{}'); } catch { return {}; } }, [a?.body]);
  const setStatus = async (status: Agreement['status'], message: string) => { if (a && await agreements.update(a, { status })) toast(message); };
  if (!a) return <div className="page"><p className="muted">{agreements.loading ? 'Loading agreement…' : agreements.error ?? 'This agreement is not available.'}</p><Button icon={ArrowLeft} onClick={() => go('agreements')}>Agreements</Button></div>;
  return <div className="page page-wide pdf-page">
    <div className="pdf-toolbar">
      <Button variant="ghost" icon={ArrowLeft} onClick={() => go('agreements')}>Back</Button>
      <span className="pdf-title"><b>{a.number}</b><Badge>{a.status}</Badge><span className="muted">{a.template} · {a.customer}</span></span>
      <div className="spacer" />
      <Button icon={Pencil} onClick={() => go('agreement-builder')}>Edit draft</Button>
      <Button icon={Printer} onClick={() => window.print()}>Print</Button>
      <Button icon={Download} onClick={() => toast('PDF saved to Downloads')}>PDF</Button>
      <Button icon={Upload} onClick={() => toast('Signed copy attached')}>Upload signed</Button>
      {a.status === 'Signed' ? <Button variant="primary" icon={FileSignature} onClick={() => void setStatus('Executed', 'Agreement marked as executed')}>Mark executed</Button>
        : ['Pending Signatory', 'Sent'].includes(a.status) ? <Button variant="primary" icon={FileSignature} onClick={() => void setStatus('Signed', 'Recorded as signed')}>Mark signed</Button>
        : <Button variant="primary" icon={Send} onClick={() => void setStatus('Pending Signatory', 'Sent to the authorised signatory')}>Request signatory</Button>}
    </div>
    <div className="pdf-canvas zoom-fit"><AgreementDoc customer={a.customer} template={a.template} body={overrides} /></div>
  </div>;
}
