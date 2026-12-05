import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { harness } from './harness';

const identities = {
  ceo: { id: 'user_ceo', email: 'ceo@example.test' },
  cfo: { id: 'user_cfo', email: 'cfo@example.test' },
  cmo: { id: 'user_cmo', email: 'cmo@example.test' },
  staff: { id: 'user_staff', email: 'staff@example.test' },
  other: { id: 'user_other', email: 'other@example.test' },
  invitee: { id: 'user_invitee', email: 'new.hire@example.test' },
  impostor: { id: 'user_impostor', email: 'new.hire@example.test' },
};

test('workspace records, approvals, finance, permissions, members and the public site', async (t) => {
  const { db, request, signIn } = await harness(identities, {
    CEO: identities.ceo.email, CFO: identities.cfo.email, CMO: identities.cmo.email,
  });
  t.after(() => db.close());
  await db.query(
    `insert into ascel_members (clerk_user_id, email, display_name, role, discount_limit_bps) values
      ('user_ceo', 'ceo@example.test', 'Test CEO', 'CEO', null), ('user_cfo', 'cfo@example.test', 'Test CFO', 'CFO', null),
      ('user_cmo', 'cmo@example.test', 'Test CMO', 'CMO', null), ('user_staff', 'staff@example.test', 'Test Staff', 'Staff', 1000),
      ('user_other', 'other@example.test', 'Other Staff', 'Staff', 0)`,
  );
  const ceo = await signIn('ceo');
  const cfo = await signIn('cfo');
  const cmo = await signIn('cmo');
  const staff = await signIn('staff');
  const other = await signIn('other');
  const save = (token: string, resource: string, data: Record<string, unknown>, want = 201) =>
    request('/v1/r/' + resource, want, { method: 'POST', token, data: { id: randomUUID(), ...data } }).then((r) => r.payload?.record);
  const update = (token: string, resource: string, row: { id: string; rev: number }, data: Record<string, unknown>, want = 200) =>
    request(`/v1/r/${resource}/${row.id}`, want, { method: 'PATCH', token, data: { rev: row.rev, ...data } }).then((r) => r.payload?.record);
  const list = (token: string, resource: string, want = 200) => request('/v1/r/' + resource, want, { token }).then((r) => r.payload?.records);

  // Input validation and unknown resources.
  await request('/v1/r/leads', 401);
  await request('/v1/r/nope', 404, { token: ceo });
  await save(ceo, 'leads', { company: '' }, 400);
  await save(ceo, 'leads', { company: 'Acme', createdBy: randomUUID() }, 400);

  // Staff see and edit only their own leads; the owner is forced to the author.
  const ceoLead = await save(ceo, 'leads', { company: 'Northwind Logistics', value: 420_000_00, stage: 'Meeting Scheduled', source: 'Referral' });
  const staffLead = await save(staff, 'leads', { company: 'Spice Route', value: 185_000_00, source: 'Instagram', ownerId: ceoLead.id });
  assert.equal(staffLead.owner, 'Test Staff');
  assert.deepEqual((await list(staff, 'leads')).map((lead: { id: string }) => lead.id), [staffLead.id]);
  assert.equal((await list(ceo, 'leads')).length, 2);
  await request('/v1/r/leads/' + ceoLead.id, 404, { token: staff });
  await update(staff, 'leads', ceoLead, { stage: 'Lost' }, 404);
  const movedLead = await update(staff, 'leads', staffLead, { stage: 'Negotiation', nextFollowUp: '2026-12-09' });
  assert.equal(movedLead.rev, 2);
  await update(staff, 'leads', staffLead, { stage: 'Lost' }, 409);
  assert.equal((await request('/v1/r/leads?q=spice', 200, { token: ceo })).payload.records.length, 1);
  await request(`/v1/r/leads/${staffLead.id}?rev=2`, 403, { method: 'DELETE', token: staff });

  // Catalogue: staff can read but not write.
  const service = await save(ceo, 'services', { slug: 'business-website', name: 'Business website', price: 45_000_00, minPrice: 38_000_00, tax: 18, published: true, showPrice: true });
  await save(staff, 'services', { slug: 'x', name: 'X', price: 1 }, 403);
  assert.equal((await list(staff, 'services'))[0].tax, 18);

  // Quotation totals: intra-state (West Bengal) splits CGST/SGST; integer paise throughout.
  const kolkata = await save(staff, 'customers', { name: 'Lotus Wellness', gstin: '19AAGCL5521K1Z2' });
  const delhi = await save(ceo, 'customers', { name: 'Apex Fitness', stateCode: '07' });
  const items = [{ serviceId: service.id, name: 'Business website', qty: 1, unit: 45_000_00, tax: 18 }, { name: 'Hosting', qty: 3, unit: 333_33, tax: 18 }];
  const quote = await save(staff, 'quotations', { customerId: kolkata.id, items, discount: 5 });
  assert.match(quote.number, /^ASC-Q-\d{4}-0001$/);
  assert.equal(quote.subtotal, 45_000_00 + 999_99);
  assert.equal(quote.discountAmount, 2_250_00 + 50_00);
  assert.equal(quote.cgst + quote.sgst, Math.round(42_750_00 * 0.18) + Math.round(949_99 * 0.18));
  assert.equal(quote.igst, 0);
  assert.equal(quote.total, quote.subtotal - quote.discountAmount + quote.cgst + quote.sgst);
  const interstate = await save(ceo, 'quotations', { customerId: delhi.id, items: [{ name: 'SEO', qty: 1, unit: 15_000_00, tax: 18 }] });
  assert.equal(interstate.igst, 2_700_00);
  assert.equal(interstate.cgst, 0);

  // Within the staff discount limit (10%) the quotation can be sent; above it, approval is required.
  const sent = await update(staff, 'quotations', quote, { status: 'Sent' });
  assert.equal(sent.status, 'Sent');
  await update(staff, 'quotations', sent, { discount: 8 }, 422);
  const big = await save(staff, 'quotations', { customerId: kolkata.id, items, discount: 14, status: 'Sent' });
  assert.equal(big.status, 'Pending Approval');
  const belowMinimum = await save(ceo, 'quotations', { customerId: kolkata.id, items: [{ ...items[0], unit: 30_000_00 }], status: 'Approved' });
  assert.equal(belowMinimum.status, 'Pending Approval');
  const approvals = await list(ceo, 'approvals');
  assert.equal(approvals.length, 2);
  assert.deepEqual((await list(staff, 'approvals')).map((a: { subjectId: string }) => a.subjectId), [big.id]);
  const forBig = approvals.find((a: { subjectId: string }) => a.subjectId === big.id);
  const forCeo = approvals.find((a: { subjectId: string }) => a.subjectId === belowMinimum.id);
  await request(`/v1/approvals/${forBig.id}/decision`, 403, { method: 'POST', token: staff, data: { decision: 'approve' } });
  await request(`/v1/approvals/${forCeo.id}/decision`, 403, { method: 'POST', token: ceo, data: { decision: 'approve' } });
  assert.equal((await request('/v1/dashboard', 200, { token: cfo })).payload.approvals, 2);
  await request(`/v1/approvals/${forBig.id}/decision`, 200, { method: 'POST', token: cfo, data: { decision: 'approve', note: 'Strategic account' } });
  await request(`/v1/approvals/${forBig.id}/decision`, 409, { method: 'POST', token: cmo, data: { decision: 'approve' } });
  const approved = (await request('/v1/r/quotations/' + big.id, 200, { token: staff })).payload.record;
  assert.equal(approved.status, 'Approved');
  assert.ok(approved.approvedAt);
  assert.equal((await update(staff, 'quotations', approved, { status: 'Sent' })).status, 'Sent');
  await request(`/v1/approvals/${forCeo.id}/decision`, 200, { method: 'POST', token: cmo, data: { decision: 'reject' } });
  assert.equal((await request('/v1/r/quotations/' + belowMinimum.id, 200, { token: ceo })).payload.record.status, 'Draft');

  // Expenses: staff expenses wait for approval; ₹1,00,000 and above needs two founders.
  const laptop = await save(staff, 'expenses', { category: 'Hardware', vendor: 'Apple India', amount: 189_900_00, status: 'Approved' });
  assert.equal(laptop.status, 'Pending');
  await update(staff, 'expenses', laptop, { status: 'Approved' }, 422);
  const laptopApproval = (await list(ceo, 'approvals')).find((a: { subjectId: string }) => a.subjectId === laptop.id);
  assert.equal(laptopApproval.required, 2);
  await request(`/v1/approvals/${laptopApproval.id}/decision`, 200, { method: 'POST', token: cfo, data: { decision: 'approve' } });
  assert.equal((await request('/v1/r/expenses/' + laptop.id, 200, { token: staff })).payload.record.status, 'Pending');
  await request(`/v1/approvals/${laptopApproval.id}/decision`, 200, { method: 'POST', token: ceo, data: { decision: 'approve' } });
  assert.equal((await request('/v1/r/expenses/' + laptop.id, 200, { token: staff })).payload.record.status, 'Approved');
  assert.equal((await save(cfo, 'expenses', { category: 'Software', vendor: 'Supabase', amount: 2_075_00, status: 'Approved' })).status, 'Approved');
  await list(other, 'expenses').then((rows) => assert.deepEqual(rows, []));

  // Invoices and payments are finance-only; issued invoices are locked; payments drive the status.
  await list(staff, 'invoices', 403);
  await save(cmo, 'invoices', { customerId: delhi.id }, 403);
  const invoice = await save(cfo, 'invoices', { customerId: kolkata.id, items: [{ name: 'Website', qty: 1, unit: 10_000_00, tax: 18 }] });
  await save(cfo, 'payments', { invoiceId: invoice.id, amount: 1_000_00 }, 422);
  const issued = await update(cfo, 'invoices', invoice, { status: 'Issued', issued: '2026-12-01', due: '2026-12-15' });
  assert.equal(issued.amount, 11_800_00);
  await update(cfo, 'invoices', issued, { items: [{ name: 'Website', qty: 2, unit: 10_000_00, tax: 18 }] }, 422);
  await request(`/v1/r/invoices/${issued.id}?rev=${issued.rev}`, 422, { method: 'DELETE', token: cfo });
  await save(cfo, 'payments', { invoiceId: invoice.id, amount: 5_900_00, method: 'UPI', receivedOn: '2026-12-05' });
  const partial = (await request('/v1/r/invoices/' + invoice.id, 200, { token: cfo })).payload.record;
  assert.equal(partial.paid, 5_900_00);
  assert.ok(['Partially paid', 'Overdue'].includes(partial.status));
  const customer = (await request('/v1/r/customers/' + kolkata.id, 200, { token: ceo })).payload.record;
  assert.equal(customer.lifetime, 5_900_00);
  assert.equal(customer.outstanding, 5_900_00);
  const dashboard = (await request('/v1/dashboard', 200, { token: cfo })).payload;
  assert.equal(dashboard.finance.outstanding, 5_900_00);
  assert.equal(dashboard.finance.months.length, 12);
  assert.equal(dashboard.leads.open, 2);
  const staffDashboard = (await request('/v1/dashboard', 200, { token: staff })).payload;
  assert.equal(staffDashboard.finance, undefined);
  assert.equal(staffDashboard.leads.open, 1);

  // Projects and tasks: staff see projects they are assigned to and only their own tasks.
  const project = await save(ceo, 'projects', { name: 'Lotus onboarding', department: 'Engineering', customerId: kolkata.id, budget: 42_000_00 });
  await save(staff, 'projects', { name: 'Nope', department: 'Sales' }, 403);
  assert.deepEqual(await list(staff, 'projects'), []);
  await request(`/v1/projects/${project.id}/assignments`, 201, { method: 'POST', token: ceo, data: { email: identities.staff.email } });
  assert.deepEqual((await list(staff, 'projects'))[0].team, ['Test Staff']);
  const task = await save(ceo, 'tasks', { title: 'Meta verification', projectId: project.id, assigneeId: (await list(staff, 'projects'))[0].leadId ?? null });
  assert.match(task.number, /^ASC-\d{4}$/);
  await save(staff, 'tasks', { title: 'Someone else', assigneeId: null }, 403);

  // Permission matrix: only the CEO changes it; founder-only resources can never be granted to staff.
  await request('/v1/permissions', 403, { token: staff });
  assert.ok((await request('/v1/permissions', 200, { token: cmo })).payload.permissions.length > 40);
  const grant = { resource: 'campaigns', role: 'Staff', read: 'all', write: 'own', delete: false };
  await request('/v1/permissions', 403, { method: 'PUT', token: cmo, data: grant });
  await request('/v1/permissions', 422, { method: 'PUT', token: ceo, data: { ...grant, resource: 'invoices' } });
  await save(staff, 'campaigns', { name: 'Reels', channel: 'Instagram' }, 403);
  await request('/v1/permissions', 204, { method: 'PUT', token: ceo, data: grant });
  await save(staff, 'campaigns', { name: 'Reels', channel: 'Instagram' });

  // Members: the CEO/COO invite staff; the first matching verified Google account claims the invitation.
  await request('/v1/members', 403, { method: 'POST', token: cmo, data: { id: randomUUID(), email: 'x@example.test', name: 'X' } });
  const inviteId = randomUUID();
  await request('/v1/members', 201, { method: 'POST', token: ceo, data: { id: inviteId, email: identities.invitee.email, name: 'New Hire', discountLimit: 5 } });
  await request('/v1/members', 409, { method: 'POST', token: ceo, data: { id: randomUUID(), email: identities.invitee.email, name: 'Dup' } });
  const invitee = await signIn('invitee');
  assert.equal((await request('/v1/session', 200, { token: invitee })).payload.member.role, 'Staff');
  const { payload: { challengeId } } = await request('/v1/desktop/challenges', 201, {
    method: 'POST', data: { verifierHash: 'a'.repeat(64), deviceKey: 'b'.repeat(64), platform: 'windows', label: 'Impostor' },
  });
  await request('/v1/desktop/authorize', 403, { method: 'POST', origin: 'https://login.example.test', token: 'impostor', data: { challengeId } });
  const directory = (await request('/v1/members', 200, { token: staff })).payload.members;
  assert.equal(directory.some((m: { email?: string }) => m.email), false);
  const hire = (await request('/v1/members', 200, { token: ceo })).payload.members.find((m: { id: string }) => m.id === inviteId);
  assert.equal(hire.discountLimit, 5);
  assert.equal(hire.invited, false);
  await request('/v1/members/' + inviteId, 204, { method: 'PATCH', token: ceo, data: { rev: hire.rev, active: false } });
  await request('/v1/session', 401, { token: invitee });

  // Audit trail records actions; staff cannot read it.
  await request('/v1/audit', 403, { token: staff });
  const audit = (await request('/v1/audit', 200, { token: ceo })).payload.entries.map((e: { action: string }) => e.action);
  for (const action of ['leads.created', 'approval.approve', 'permission.changed', 'member.invited', 'member.deactivated']) {
    assert.ok(audit.includes(action), action);
  }

  // Public website: published content only, exact-origin CORS, Turnstile-protected enquiries.
  await save(cmo, 'site_pages', { slug: 'home', title: 'AscelStack', body: [{ type: 'hero', data: { heading: 'Software for growing businesses' } }], published: true });
  await save(cmo, 'site_pages', { slug: 'draft', title: 'Draft' });
  await save(cmo, 'site_posts', { slug: 'pos-guide', title: 'POS guide', body: '# Hello', published: true });
  await save(staff, 'site_posts', { slug: 'x', title: 'X' }, 403);
  await save(cmo, 'site_pages', { slug: 'bad', title: 'Bad', body: [{ type: 'script', data: {} }] }, 400);
  const site = 'https://site.example.test';
  const { payload: content, headers } = await request('/public/v1/site', 200, { origin: site });
  assert.equal(headers.get('access-control-allow-origin'), site);
  assert.match(headers.get('cache-control') ?? '', /public/);
  assert.deepEqual(content.pages.map((p: { slug: string }) => p.slug), ['home']);
  assert.equal(content.services[0].price, 45_000_00);
  assert.equal(JSON.stringify(content).includes('minPrice'), false);
  await request('/public/v1/site', 403, { origin: 'https://evil.example.test' });
  await request('/public/v1/posts/pos-guide', 200, { origin: site });
  await request('/public/v1/posts/draft', 404, { origin: site });
  assert.equal((await request('/public/v1/posts', 200)).payload.posts.length, 1);

  const enquiry = { name: 'Ritu Sharma', email: 'ritu@cafe.example', company: 'Café Mocha', service: 'QR ordering', message: 'Call me', page: '/contact' };
  await request('/public/v1/enquiries', 403, { method: 'POST', origin: site, data: { ...enquiry, turnstileToken: 'bot' } });
  await request('/public/v1/enquiries', 403, { method: 'POST', data: { ...enquiry, turnstileToken: 'human' } });
  await request('/public/v1/enquiries', 202, { method: 'POST', origin: site, data: { ...enquiry, turnstileToken: 'human' } });
  await request('/public/v1/enquiries', 202, { method: 'POST', origin: site, data: { ...enquiry, turnstileToken: 'human' } });
  await request('/public/v1/enquiries', 202, { method: 'POST', origin: site, data: { ...enquiry, email: 'bot@x.example', website: 'spam', turnstileToken: 'bot' } });
  const websiteLeads = (await list(ceo, 'leads')).filter((lead: { source: string }) => lead.source === 'Website form');
  assert.equal(websiteLeads.length, 1);
  assert.equal(websiteLeads[0].stage, 'New Lead');
  await request('/public/v1/enquiries', 204, { method: 'OPTIONS', origin: site });

  // No API role can touch the tables directly.
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await assert.rejects(db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query('select * from public.ascel_leads');
    }), /permission denied/);
  }
  await assert.rejects(db.transaction(async (tx) => {
    await tx.exec('set local role anon');
    await tx.query("select public.ascel_public_site()");
  }), /permission denied/);
});
