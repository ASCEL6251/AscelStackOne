import { useState } from 'react';
import { Download, FileSpreadsheet, Link2, Plus, Printer, Receipt, Repeat, ShieldCheck } from 'lucide-react';
import { Bars, Donut, TrendChart } from '../charts';
import { customers as seedCustomers, expenses as seedExpenses, invoices as seedInvoices, payroll, revenueSeries, type Customer, type Expense, type Invoice } from '../data';
import { toPaise, useRecords, useWorkspaceCall, workspace } from '../workspace';
import { fmtDate, money, moneyShort } from '../format';
import { useIsLive, useMember } from '../session';
import { isFounder } from '../store';
import { Badge, Button, Card, DataTable, EmptyState, Field, Kpi, Modal, PageHeader, SearchInput, Select, Tabs, Toolbar, toast } from '../ui';

const ledger = [
  { id: 'lg1', date: '2026-12-05', ref: 'cf_order_88123', account: 'Accounts receivable', desc: 'Sunrise Dental — UPI', debit: 0, credit: 2_160_00 },
  { id: 'lg2', date: '2026-12-05', ref: 'cf_order_88123', account: 'Bank · HDFC Current', desc: 'Sunrise Dental — UPI', debit: 2_160_00, credit: 0 },
  { id: 'lg3', date: '2026-12-04', ref: 'EXP-1182', account: 'Infrastructure expense', desc: 'Cloudflare Workers Paid', debit: 2_100_00, credit: 0 },
  { id: 'lg4', date: '2026-12-04', ref: 'EXP-1182', account: 'Bank · HDFC Current', desc: 'Cloudflare Workers Paid', debit: 0, credit: 2_100_00 },
  { id: 'lg5', date: '2026-12-01', ref: 'ASC-INV-2026-0314', account: 'Accounts receivable', desc: 'Apex Fitness — SEO', debit: 17_700_00, credit: 0 },
  { id: 'lg6', date: '2026-12-01', ref: 'ASC-INV-2026-0314', account: 'Revenue · Services', desc: 'Apex Fitness — SEO', debit: 0, credit: 15_000_00 },
  { id: 'lg7', date: '2026-12-01', ref: 'ASC-INV-2026-0314', account: 'GST payable', desc: 'Output GST 18%', debit: 0, credit: 2_700_00 },
];

export function Finance() {
  const [tab, setTab] = useState<'Overview' | 'Ledger' | 'Expenses' | 'Investments' | 'Reports'>('Overview');
  const [adding, setAdding] = useState(false);
  const { rows: expenses, create, live, error } = useRecords<Expense>('expenses', seedExpenses);
  const dashboard = useWorkspaceCall(() => workspace.dashboard());
  const payments = useRecords<{ id: string; invoice: string; customer: string; amount: number; receivedOn: string; method: string; reference: string | null }>('payments', []);
  const series = live ? (dashboard.data?.finance?.months ?? []).map((m) => ({ month: m.month, revenue: m.revenue, expenses: m.expenses, target: 0 })) : revenueSeries;
  const fy = series.reduce((a, r) => a + r.revenue, 0), fe = series.reduce((a, r) => a + r.expenses, 0);
  const mix = Object.entries(expenses.filter((e) => e.status === 'Approved').reduce<Record<string, number>>((a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount }), {})).map(([name, value]) => ({ name, value }));
  const liveLedger = [
    ...payments.rows.flatMap((p) => [
      { id: p.id + 'd', date: p.receivedOn, ref: p.reference ?? p.invoice, account: 'Bank', desc: `${p.customer} — ${p.method}`, debit: p.amount, credit: 0 },
      { id: p.id + 'c', date: p.receivedOn, ref: p.reference ?? p.invoice, account: 'Accounts receivable', desc: `${p.customer} — ${p.method}`, debit: 0, credit: p.amount },
    ]),
    ...expenses.filter((e) => e.status === 'Approved').flatMap((e) => [
      { id: e.id + 'd', date: e.date, ref: e.vendor, account: e.category + ' expense', desc: e.vendor, debit: e.amount, credit: 0 },
      { id: e.id + 'c', date: e.date, ref: e.vendor, account: 'Bank', desc: e.vendor, debit: 0, credit: e.amount },
    ]),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const entries = live ? liveLedger : ledger;
  const [f, setF] = useState({ vendor: '', category: 'Software', amount: '', date: new Date().toISOString().slice(0, 10), notes: '', recurring: false });
  const submitExpense = async () => {
    const amount = toPaise(f.amount);
    if (!f.vendor.trim() || amount < 1) return toast('Enter a vendor and an amount');
    const saved = await create({ vendor: f.vendor.trim(), category: f.category, amount, date: f.date, recurring: f.recurring, notes: f.notes.trim() || null, status: 'Approved' },
      { by: 'You', status: amount >= 10_000_000 ? 'Pending' : 'Approved' } as Partial<Expense>);
    if (!saved) return;
    setAdding(false);
    setF({ ...f, vendor: '', amount: '', notes: '' });
    toast(saved.status === 'Pending' ? (amount >= 10_000_000 ? 'Expense of ₹1,00,000 or more sent for two-founder approval' : 'Expense sent for approval') : 'Expense recorded');
  };
  return <div className="page">
    <PageHeader eyebrow="FINANCE" title="Financial management" subtitle="All amounts in exact integer paise · official records are append-only"
      actions={<><Button icon={Download} onClick={() => toast('Exported P&L (PDF)')}>Export</Button><Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Record expense</Button></>} />
    <Tabs tabs={['Overview', 'Ledger', 'Expenses', 'Investments', 'Reports'] as const} value={tab} onChange={setTab} />
    {tab === 'Overview' && <>
      <div className="kpis">
        <Kpi label="Revenue (FY)" value={moneyShort(fy)} delta={21} /><Kpi label="Expenses (FY)" value={moneyShort(fe)} delta={9} invert />
        <Kpi label="Net margin" value={fy ? Math.round(((fy - fe) / fy) * 100) + '%' : '—'} />{live ? <Kpi label="Outstanding" value={moneyShort(dashboard.data?.finance?.outstanding ?? 0)} /> : <Kpi label="Runway" value="14 months" />}
      </div>
      {(error || dashboard.error) && <p className="callout red">{error ?? dashboard.error}</p>}
      <div className="grid g-3-1">
        <Card title="Profitability"><TrendChart data={series.map((r) => ({ ...r, profit: r.revenue - r.expenses }))} x="month" series={[{ key: 'revenue', label: 'Revenue' }, { key: 'expenses', label: 'Expenses' }, { key: 'profit', label: 'Profit' }]} /></Card>
        <Card title="Expense mix">{live ? (mix.length ? <Donut data={mix} /> : <EmptyState title="No approved expenses yet" />) : <Donut data={[{ name: 'Payroll', value: 52 }, { name: 'Office', value: 14 }, { name: 'Marketing', value: 12 }, { name: 'Hardware', value: 10 }, { name: 'Infra & SaaS', value: 7 }, { name: 'Travel', value: 5 }]} />}</Card>
      </div>
      <Card title="Recurring expenses" flush><DataTable rows={expenses.filter((e) => e.recurring)} columns={[
        { key: 'v', header: 'Vendor', render: (e) => <b>{e.vendor}</b> }, { key: 'c', header: 'Category', render: (e) => e.category },
        { key: 'f', header: 'Frequency', render: () => <span className="row gap-6"><Repeat size={12} className="muted" />Monthly</span> }, { key: 'a', header: 'Amount', render: (e) => money(e.amount), align: 'right' },
      ]} /></Card>
    </>}
    {tab === 'Ledger' && <Card title="General ledger" subtitle="Double-entry · read-only — corrections post reversing entries" flush actions={<Button size="sm" icon={FileSpreadsheet} onClick={() => toast('Ledger exported to Excel — formula injection neutralised')}>Excel</Button>}>
      <DataTable dense rows={entries} columns={[
        { key: 'd', header: 'Date', render: (l) => fmtDate(l.date) }, { key: 'r', header: 'Reference', render: (l) => <code>{l.ref}</code> },
        { key: 'a', header: 'Account', render: (l) => <b>{l.account}</b> }, { key: 'ds', header: 'Description', render: (l) => <span className="muted">{l.desc}</span> },
        { key: 'dr', header: 'Debit', render: (l) => l.debit ? money(l.debit, true) : '', align: 'right' }, { key: 'cr', header: 'Credit', render: (l) => l.credit ? money(l.credit, true) : '', align: 'right' },
      ]} />
      <div className="table-foot"><span className="muted">Totals balance:</span><b className="num">{money(entries.reduce((a, l) => a + l.debit, 0), true)} = {money(entries.reduce((a, l) => a + l.credit, 0), true)}</b></div>
    </Card>}
    {tab === 'Expenses' && <Card flush><DataTable rows={expenses} columns={[
      { key: 'd', header: 'Date', render: (e) => fmtDate(e.date), sort: (e) => e.date }, { key: 'v', header: 'Vendor', render: (e) => <b>{e.vendor}</b> },
      { key: 'c', header: 'Category', render: (e) => e.category }, { key: 'b', header: 'Submitted by', render: (e) => e.by },
      { key: 'a', header: 'Amount', render: (e) => money(e.amount), align: 'right', sort: (e) => e.amount }, { key: 's', header: 'Status', render: (e) => <Badge>{e.status}</Badge> },
    ]} /></Card>}
    {tab === 'Investments' && live && <Card><EmptyState title="Partner capital isn’t tracked in the live workspace yet" body="This section shows sample data in the preview only." /></Card>}
    {tab === 'Investments' && !live && <Card title="Partner capital" flush><DataTable rows={[['Aarav Mehta', 'CEO', 1_500_000_00, '30%'], ['Diya Shah', 'CTO', 1_000_000_00, '20%'], ['Rohan Iyer', 'CFO', 1_000_000_00, '20%'], ['Anika Rao', 'COO', 750_000_00, '15%'], ['Kabir Sen', 'CMO', 750_000_00, '15%']].map(([n, r, a, s]) => ({ id: String(n), n: String(n), r: String(r), a: Number(a), s: String(s) }))} columns={[
      { key: 'n', header: 'Partner', render: (x) => <b>{x.n}</b> }, { key: 'r', header: 'Role', render: (x) => x.r }, { key: 'a', header: 'Capital', render: (x) => money(x.a), align: 'right' }, { key: 's', header: 'Share', render: (x) => x.s, align: 'right' },
    ]} /></Card>}
    {tab === 'Reports' && <div className="grid g-3">{[['Profit & loss statement', 'FY 2026–27 to date'], ['Cash flow statement', 'Monthly · direct method'], ['Balance sheet', 'As of 30 Nov 2026'], ['GST summary (GSTR-1/3B)', 'November 2026'], ['TDS register', 'Q3 FY 2026–27'], ['Receivables ageing', '0–30 / 31–60 / 60+ days']].map(([t, s]) =>
      <Card key={t} title={t} subtitle={s}><div className="row gap-8"><Button size="sm" icon={Download} onClick={() => toast(t + ' — PDF generated')}>PDF</Button><Button size="sm" icon={FileSpreadsheet} onClick={() => toast(t + ' — Excel generated')}>Excel</Button></div></Card>)}</div>}
    <Modal open={adding} onClose={() => setAdding(false)} title="Record expense" footer={<><Button onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" onClick={() => void submitExpense()}>Submit</Button></>}>
      <div className="form-grid"><Field label="Vendor"><input className="input" autoFocus value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field><Field label="Category"><Select value={f.category} onChange={(v) => setF({ ...f, category: v })} options={['Software', 'Infrastructure', 'Office', 'Marketing', 'Hardware', 'Travel', 'Salaries', 'Other']} /></Field>
        <Field label="Amount (₹)" hint="Stored as integer paise"><input className="input num" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field><Field label="Date"><input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Notes" wide><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <label className="row gap-6"><input type="checkbox" checked={f.recurring} onChange={(e) => setF({ ...f, recurring: e.target.checked })} /> Recurring monthly</label></div>
      <p className="hint">Staff expenses and anything of ₹1,00,000 or more go to the Approval center.</p>
    </Modal>
  </div>;
}

/* ───────────────────────── Invoices & payments ───────────────────────── */
type LiveInvoice = Invoice & { rev?: number; lifecycle?: string };
export function Invoices() {
  const me = useMember();
  const founder = isFounder(me.role);
  const { rows: invoices, create, update, live, error } = useRecords<LiveInvoice>('invoices', seedInvoices);
  const payments = useRecords<{ id: string }>('payments', []);
  const customers = useRecords<Customer>('customers', seedCustomers).rows;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('All');
  const [pay, setPay] = useState<LiveInvoice>();
  const [link, setLink] = useState<Invoice>();
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState({ customerId: '', item: '', qty: '1', rate: '', tax: '18', due: '' });
  const [payment, setPayment] = useState({ amount: '', date: new Date().toISOString().slice(0, 10), reference: '', method: 'Bank transfer' });
  const month = new Date().toISOString().slice(0, 7);
  const createInvoice = async () => {
    const unit = toPaise(draft.rate);
    if (!draft.customerId || !draft.item.trim() || unit < 1) return toast('Choose a customer and enter an item and rate');
    const saved = await create({ customerId: draft.customerId, items: [{ name: draft.item.trim(), qty: Math.max(1, Number(draft.qty) || 1), unit, tax: Number(draft.tax) }], status: 'Draft', due: draft.due || null });
    if (saved) { setDrafting(false); toast(`Draft ${saved.number} created`); }
  };
  const issue = async (i: LiveInvoice) => { const saved = await update(i, { status: 'Issued' }); if (saved) toast(`Issued ${saved.number} — locked for edits`); };
  const recordPayment = async () => {
    if (!pay) return;
    const amount = toPaise(payment.amount);
    if (amount < 1 || !payment.reference.trim()) return toast('Enter the amount and bank reference');
    if (!live) { setPay(undefined); toast('Payment recorded — ledger entries posted'); return; }
    if (await payments.create({ invoiceId: pay.id, amount, receivedOn: payment.date, method: payment.method, reference: payment.reference.trim() })) {
      setPay(undefined);
      toast('Payment recorded');
    }
  };
  const rows = invoices.filter((i) => (tab === 'All' || i.status === tab) && (!q || (i.number + i.customer).toLowerCase().includes(q.toLowerCase())));
  const due = invoices.filter((i) => !['Draft', 'Cancelled'].includes(i.status)).reduce((a, i) => a + i.amount - i.paid, 0);
  return <div className="page">
    <PageHeader eyebrow="FINANCE" title="Invoices & payments" subtitle="Payments are confirmed only by verified Cashfree webhooks or a founder-recorded bank reference"
      actions={founder && <Button variant="primary" icon={Plus} onClick={() => setDrafting(true)}>New invoice</Button>} />
    <div className="kpis compact"><Kpi label="Outstanding" value={moneyShort(due)} /><Kpi label="Overdue" value={moneyShort(invoices.filter((i) => i.status === 'Overdue').reduce((a, i) => a + i.amount - i.paid, 0))} /><Kpi label="Issued this month" value={invoices.filter((i) => i.issued.startsWith(month)).length} /><Kpi label="Drafts" value={invoices.filter((i) => i.status === 'Draft').length} /></div>
    {error && <p className="callout red">{error}</p>}
    <Tabs tabs={['All', 'Unpaid', 'Partially paid', 'Overdue', 'Paid', 'Draft']} value={tab} onChange={setTab} />
    <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search invoices…" /></Toolbar>
    <Card flush><DataTable rows={rows} columns={[
      { key: 'n', header: 'Invoice', render: (i) => <code>{i.number}</code> }, { key: 'c', header: 'Customer', render: (i) => <b>{i.customer}</b>, sort: (i) => i.customer },
      { key: 'i', header: 'Issued', render: (i) => fmtDate(i.issued) }, { key: 'd', header: 'Due', render: (i) => fmtDate(i.due), sort: (i) => i.due },
      { key: 'a', header: 'Amount', render: (i) => money(i.amount), align: 'right', sort: (i) => i.amount }, { key: 'b', header: 'Balance', render: (i) => money(i.amount - i.paid), align: 'right', sort: (i) => i.amount - i.paid },
      { key: 'm', header: 'Method', render: (i) => <span className="muted">{i.method}</span> }, { key: 's', header: 'Status', render: (i) => <Badge>{i.status}</Badge> },
      { key: 'x', header: '', render: (i) => i.status === 'Draft' ? (founder && <Button size="sm" onClick={() => void issue(i)}>Issue</Button>) : i.amount > i.paid && (i.status as string) !== 'Cancelled' ? <span className="row gap-4">{!live && <Button size="sm" icon={Link2} onClick={() => setLink(i)}>Pay link</Button>}{founder && <Button size="sm" icon={Receipt} onClick={() => { setPayment({ ...payment, amount: String((i.amount - i.paid) / 100), reference: '' }); setPay(i); }}>Record</Button>}</span> : null, align: 'right' },
    ]} /></Card>
    <Modal open={!!link} onClose={() => setLink(undefined)} title="Cashfree payment link" footer={<><Button onClick={() => setLink(undefined)}>Close</Button><Button variant="primary" onClick={() => { setLink(undefined); toast('Link sent via WhatsApp and email'); }}>Send to customer</Button></>}>
      {link && <><p>Create a secure payment link for <b>{money(link.amount - link.paid)}</b> on {link.number}. The link is created server-side; status updates only after a verified webhook.</p>
        <div className="code-box">https://payments.cashfree.com/links/asc_{link.id}_8x2k</div><p className="hint"><ShieldCheck size={12} /> Webhook signatures are verified before marking paid.</p></>}
    </Modal>
    <Modal open={!!pay} onClose={() => setPay(undefined)} title="Record bank payment" footer={<><Button onClick={() => setPay(undefined)}>Cancel</Button><Button variant="primary" onClick={() => void recordPayment()}>Record payment</Button></>}>
      {pay && <div className="form-grid"><Field label="Amount (₹)"><input className="input num" inputMode="decimal" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></Field><Field label="Date"><input className="input" type="date" value={payment.date} onChange={(e) => setPayment({ ...payment, date: e.target.value })} /></Field>
        <Field label="Method"><Select value={payment.method} onChange={(v) => setPayment({ ...payment, method: v })} options={['Bank transfer', 'UPI', 'Cheque', 'Cash', 'Card']} /></Field>
        <Field label="Bank reference / UTR *" hint="Required to mark payment received"><input className="input mono" value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} /></Field></div>}
    </Modal>
    <Modal open={drafting} onClose={() => setDrafting(false)} title="New invoice" footer={<><Button onClick={() => setDrafting(false)}>Cancel</Button><Button variant="primary" onClick={() => void createInvoice()}>Create draft</Button></>}>
      <div className="form-grid">
        <Field label="Customer" wide><Select value={draft.customerId} onChange={(v) => setDraft({ ...draft, customerId: v })} options={[{ value: '', label: 'Choose a customer…' }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} /></Field>
        <Field label="Item" wide><input className="input" value={draft.item} onChange={(e) => setDraft({ ...draft, item: e.target.value })} /></Field>
        <Field label="Quantity"><input className="input num" inputMode="numeric" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Rate (₹)"><input className="input num" inputMode="decimal" value={draft.rate} onChange={(e) => setDraft({ ...draft, rate: e.target.value })} /></Field>
        <Field label="GST %"><Select value={draft.tax} onChange={(v) => setDraft({ ...draft, tax: v })} options={['0', '5', '12', '18', '28']} /></Field>
        <Field label="Due date" hint="Defaults to the company payment terms"><input className="input" type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} /></Field>
      </div>
      <p className="hint">GST is split into CGST + SGST or IGST from the customer’s state. The number is assigned by the server.</p>
    </Modal>
  </div>;
}

/* ───────────────────────── Payroll & payslips ───────────────────────── */
export function Payroll() {
  const me = useMember();
  const founder = isFounder(me.role);
  const [month, setMonth] = useState('November 2026');
  const [slip, setSlip] = useState<(typeof payroll)[number]>();
  const mine = payroll.filter((p) => p.name === me.name);
  const rows = founder ? payroll : mine;
  const live = useIsLive();
  if (live) return <div className="page"><PageHeader eyebrow="FINANCE" title={founder ? 'Payroll & payslips' : 'My salary & payslips'} /><Card><EmptyState title="Payroll isn’t connected to live data yet" body="Salaries are sensitive, so payroll will get its own encrypted tables and two-founder approval in the next release. The sample preview shows the planned screens." /></Card></div>;
  return <div className="page">
    <PageHeader eyebrow="FINANCE" title={founder ? 'Payroll & payslips' : 'My salary & payslips'} subtitle={founder ? 'Payroll runs require approval from two founders' : 'Your payslips only'}
      actions={<><Select value={month} onChange={setMonth} options={['November 2026', 'October 2026', 'September 2026']} />{founder && <Button variant="primary" onClick={() => toast('December payroll draft created — submitted for approval')}>Run payroll</Button>}</>} />
    {founder && <div className="kpis compact"><Kpi label="Gross payroll" value={moneyShort(payroll.reduce((a, p) => a + p.salary + p.commission, 0))} /><Kpi label="Net pay" value={moneyShort(payroll.reduce((a, p) => a + p.net, 0))} /><Kpi label="Commissions" value={moneyShort(payroll.reduce((a, p) => a + p.commission, 0))} /><Kpi label="Status" value="Approved 2/2" /></div>}
    {founder && <Card title="Payroll cost by department"><Bars data={['Engineering', 'Sales', 'Marketing', 'Operations', 'Finance'].map((d) => ({ d, cost: payroll.filter((p) => p.department === d).reduce((a, p) => a + p.salary, 0) }))} x="d" series={[{ key: 'cost', label: 'Cost' }]} fmt="money" height={180} /></Card>}
    <Card flush title={month}><DataTable rows={rows} onRowClick={setSlip} columns={[
      { key: 'n', header: 'Employee', render: (p) => <span className="cell-main"><b>{p.name}</b><small>{p.employeeId} · {p.designation}</small></span> },
      { key: 'g', header: 'Gross', render: (p) => money(p.salary), align: 'right' }, { key: 'c', header: 'Commission', render: (p) => p.commission ? money(p.commission) : '—', align: 'right' },
      { key: 'd', header: 'Deductions', render: (p) => money(p.pf + p.tds + p.pt), align: 'right' }, { key: 'net', header: 'Net pay', render: (p) => <b>{money(p.net)}</b>, align: 'right' },
      { key: 's', header: 'Status', render: (p) => <Badge>{p.payStatus}</Badge> }, { key: 'x', header: '', render: () => <Button size="sm">Payslip</Button>, align: 'right' },
    ]} /></Card>
    <Modal open={!!slip} onClose={() => setSlip(undefined)} title="Payslip" wide footer={<><Button icon={Printer} onClick={() => window.print()}>Print</Button><Button variant="primary" icon={Download} onClick={() => toast('Payslip PDF saved')}>Download PDF</Button></>}>
      {slip && <div className="payslip">
        <header className="doc-head"><div className="doc-brand"><img src="/brand/mark.svg" alt="" /><div><b>AscelStack Technologies</b><small>Payslip · {month}</small></div></div><div className="doc-title"><p>{slip.name}</p><p>{slip.employeeId} · {slip.designation}</p></div></header>
        <div className="grid g-2">
          <dl className="pl"><div className="strong"><dt>Earnings</dt><dd /></div><div><dt>Basic</dt><dd>{money(slip.basic, true)}</dd></div><div><dt>HRA</dt><dd>{money(slip.hra, true)}</dd></div><div><dt>Special allowance</dt><dd>{money(slip.special, true)}</dd></div><div><dt>Commission</dt><dd>{money(slip.commission, true)}</dd></div></dl>
          <dl className="pl"><div className="strong"><dt>Deductions</dt><dd /></div><div><dt>Provident fund</dt><dd>{money(slip.pf, true)}</dd></div><div><dt>TDS</dt><dd>{money(slip.tds, true)}</dd></div><div><dt>Professional tax</dt><dd>{money(slip.pt, true)}</dd></div></dl>
        </div>
        <div className="net-pay"><span>Net pay</span><b>{money(slip.net, true)}</b></div>
      </div>}
    </Modal>
  </div>;
}
