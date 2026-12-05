-- AscelStack One — Phase 2 workspace platform.
--
-- Adds the ERP/CRM records behind the desktop panel and the published content behind ascelstack.com.
-- Every table is reachable only through the SECURITY DEFINER functions below. No client role, and not
-- even the Worker's service role, can read or write a table directly. Each function resolves the caller
-- from a hashed device session, checks the role permission matrix in ascel_role_permissions, applies
-- row scope ("own" or "all"), and writes an audit entry.
begin;

-- ---------------------------------------------------------------------------------------------
-- Members, projects and audit: extend the foundation tables.
-- ---------------------------------------------------------------------------------------------
alter table public.ascel_members
  alter column clerk_user_id drop not null,
  add column title text check (title is null or char_length(title) <= 100),
  add column department text check (department is null or char_length(department) <= 60),
  add column discount_limit_bps integer check (discount_limit_bps between 0 and 10000),
  add column created_at timestamptz not null default now(),
  add column row_version integer not null default 1;

alter table public.ascel_audit
  alter column actor_id drop not null,
  add column resource text,
  add column data jsonb;
create index ascel_audit_order on public.ascel_audit (created_at desc, id desc);

create table public.ascel_customers (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  contact text check (char_length(contact) <= 120),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 32),
  gstin text check (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  state_code text check (state_code ~ '^[0-9]{2}$'),
  city text check (char_length(city) <= 80),
  address text check (char_length(address) <= 500),
  services text[] not null default '{}' check (cardinality(services) <= 20),
  status text not null default 'Active' check (status in ('Active', 'Onboarding', 'Inactive')),
  owner_id uuid references public.ascel_members (id)
);
create index ascel_customers_order on public.ascel_customers (created_at desc, id desc);

alter table public.ascel_projects drop constraint ascel_projects_status_check;
update public.ascel_projects set status = case status
  when 'Planned' then 'Planning' when 'In review' then 'Review' when 'Completed' then 'Delivered' else status end;
alter table public.ascel_projects
  alter column status set default 'Planning',
  add constraint ascel_projects_status_check check (status in ('Planning', 'In progress', 'At risk', 'Review', 'Delivered')),
  add column customer_id uuid references public.ascel_customers (id),
  add column lead_id uuid references public.ascel_members (id),
  add column progress integer not null default 0 check (progress between 0 and 100),
  add column budget_paise bigint not null default 0 check (budget_paise >= 0),
  add column cost_paise bigint not null default 0 check (cost_paise >= 0),
  add column priority text not null default 'Medium' check (priority in ('Urgent', 'High', 'Medium', 'Low')),
  add column updated_at timestamptz not null default now(),
  add column row_version integer not null default 1;

-- ---------------------------------------------------------------------------------------------
-- Workspace records. Money is integer paise. Tax rates are basis points (1800 = 18%).
-- ---------------------------------------------------------------------------------------------
create table public.ascel_leads (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  company text not null check (char_length(btrim(company)) between 1 and 160),
  contact text check (char_length(contact) <= 120),
  phone text check (char_length(phone) <= 32),
  email text check (char_length(email) <= 254),
  city text check (char_length(city) <= 80),
  source text not null default 'Other' check (char_length(source) between 1 and 40),
  service text check (char_length(service) <= 160),
  value_paise bigint not null default 0 check (value_paise between 0 and 1000000000000),
  score integer not null default 50 check (score between 0 and 100),
  stage text not null default 'New Lead' check (stage in ('New Lead', 'Contacted', 'Interested', 'Meeting Scheduled',
    'Quotation Sent', 'Negotiation', 'Agreement Signed', 'Payment Received', 'Converted', 'Lost')),
  owner_id uuid references public.ascel_members (id),
  next_follow_up date,
  lost_reason text check (char_length(lost_reason) <= 200),
  notes text check (char_length(notes) <= 4000),
  customer_id uuid references public.ascel_customers (id),
  consent boolean not null default false
);
create index ascel_leads_order on public.ascel_leads (created_at desc, id desc);
create index ascel_leads_email on public.ascel_leads (email);

create table public.ascel_services (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  category text not null default 'Custom services' check (char_length(category) between 1 and 80),
  billing text not null default 'One-time' check (billing in ('One-time', 'Monthly', 'Annual')),
  price_paise bigint not null default 0 check (price_paise between 0 and 1000000000000),
  min_price_paise bigint not null default 0 check (min_price_paise >= 0),
  tax_bps integer not null default 1800 check (tax_bps in (0, 500, 1200, 1800, 2800)),
  version_label text not null default 'v1' check (char_length(version_label) <= 20),
  active boolean not null default true,
  published boolean not null default false,
  show_price boolean not null default false,
  summary text check (char_length(summary) <= 1000),
  deliverables text[] not null default '{}' check (cardinality(deliverables) <= 30),
  sort integer not null default 0,
  check (min_price_paise <= price_paise)
);

create table public.ascel_quotations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  number text unique,
  customer_id uuid not null references public.ascel_customers (id),
  lead_id uuid references public.ascel_leads (id),
  owner_id uuid references public.ascel_members (id),
  status text not null default 'Draft' check (status in ('Draft', 'Pending Approval', 'Approved', 'Sent', 'Accepted',
    'Rejected', 'Expired', 'Converted')),
  issued_on date,
  valid_until date,
  discount_bps integer not null default 0 check (discount_bps between 0 and 10000),
  items jsonb not null default '[]',
  notes text check (char_length(notes) <= 4000),
  revision integer not null default 1 check (revision between 1 and 999),
  place_of_supply text,
  subtotal_paise bigint not null default 0,
  discount_paise bigint not null default 0,
  cgst_paise bigint not null default 0,
  sgst_paise bigint not null default 0,
  igst_paise bigint not null default 0,
  total_paise bigint not null default 0,
  approved_at timestamptz
);
create index ascel_quotations_order on public.ascel_quotations (created_at desc, id desc);

create table public.ascel_agreements (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  number text unique,
  customer_id uuid not null references public.ascel_customers (id),
  quotation_id uuid references public.ascel_quotations (id),
  template text not null check (char_length(template) between 1 and 120),
  template_version text not null default 'v1' check (char_length(template_version) <= 20),
  value_paise bigint not null default 0 check (value_paise between 0 and 1000000000000),
  status text not null default 'Draft' check (status in ('Draft', 'Pending Signatory', 'Sent', 'Signed', 'Executed', 'Cancelled')),
  body text check (char_length(body) <= 100000),
  owner_id uuid references public.ascel_members (id),
  signed_on date
);

create table public.ascel_tasks (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  number text unique,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  project_id uuid references public.ascel_projects (id) on delete cascade,
  assignee_id uuid references public.ascel_members (id),
  status text not null default 'To do' check (status in ('Backlog', 'To do', 'In progress', 'In review', 'Done')),
  priority text not null default 'Medium' check (priority in ('Urgent', 'High', 'Medium', 'Low')),
  due_on date,
  label text check (char_length(label) <= 40),
  estimate_hours integer not null default 0 check (estimate_hours between 0 and 1000),
  blocked_by uuid references public.ascel_tasks (id) on delete set null
);

create table public.ascel_invoices (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  number text unique,
  customer_id uuid not null references public.ascel_customers (id),
  quotation_id uuid references public.ascel_quotations (id),
  status text not null default 'Draft' check (status in ('Draft', 'Issued', 'Cancelled')),
  issued_on date,
  due_on date,
  discount_bps integer not null default 0 check (discount_bps between 0 and 10000),
  items jsonb not null default '[]',
  notes text check (char_length(notes) <= 4000),
  method text check (char_length(method) <= 60),
  place_of_supply text,
  subtotal_paise bigint not null default 0,
  discount_paise bigint not null default 0,
  cgst_paise bigint not null default 0,
  sgst_paise bigint not null default 0,
  igst_paise bigint not null default 0,
  total_paise bigint not null default 0
);

create table public.ascel_payments (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  invoice_id uuid not null references public.ascel_invoices (id),
  amount_paise bigint not null check (amount_paise between 1 and 1000000000000),
  received_on date not null default current_date,
  method text not null default 'Bank transfer' check (char_length(method) between 1 and 60),
  reference text check (char_length(reference) <= 120)
);

create table public.ascel_expenses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  spent_on date not null default current_date,
  category text not null check (char_length(category) between 1 and 60),
  vendor text not null check (char_length(vendor) between 1 and 120),
  amount_paise bigint not null check (amount_paise between 1 and 1000000000000),
  recurring boolean not null default false,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  notes text check (char_length(notes) <= 2000)
);

create table public.ascel_announcements (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 4000),
  audience text not null default 'Everyone' check (char_length(audience) between 1 and 60),
  pinned boolean not null default false
);

create table public.ascel_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  channel text not null check (char_length(channel) between 1 and 40),
  status text not null default 'Draft' check (status in ('Draft', 'Scheduled', 'Active', 'Paused', 'Ended')),
  budget_paise bigint not null default 0 check (budget_paise >= 0),
  spend_paise bigint not null default 0 check (spend_paise >= 0),
  leads integer not null default 0 check (leads >= 0),
  conversions integer not null default 0 check (conversions >= 0),
  starts_on date,
  ends_on date
);

create table public.ascel_approvals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null,
  subject_resource text not null,
  subject_id uuid not null,
  title text not null,
  detail text not null default '',
  amount_paise bigint,
  requested_by uuid references public.ascel_members (id),
  required integer not null default 1 check (required between 1 and 5),
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  decided_at timestamptz
);
create index ascel_approvals_subject on public.ascel_approvals (subject_id) where status = 'Pending';

create table public.ascel_approval_votes (
  approval_id uuid not null references public.ascel_approvals (id) on delete cascade,
  member_id uuid not null references public.ascel_members (id),
  decision text not null check (decision in ('approve', 'reject')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (approval_id, member_id)
);

-- Company settings (private) and website settings (public = true) share one key/value store.
create table public.ascel_settings (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  key text not null unique check (key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  value jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) < 65536),
  public boolean not null default false
);

create table public.ascel_site_pages (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(slug) <= 120),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text check (char_length(summary) <= 500),
  body jsonb not null default '[]' check (jsonb_typeof(body) = 'array' and pg_column_size(body) < 262144),
  seo jsonb not null default '{}' check (jsonb_typeof(seo) = 'object'),
  published boolean not null default false,
  published_at timestamptz
);

create table public.ascel_site_posts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.ascel_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  row_version integer not null default 1,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  excerpt text check (char_length(excerpt) <= 500),
  body text not null default '' check (char_length(body) <= 100000),
  cover_url text check (cover_url ~ '^https://[^\s"<>]+$' and char_length(cover_url) <= 500),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  published boolean not null default false,
  published_at timestamptz
);
create index ascel_site_posts_published on public.ascel_site_posts (published_at desc, id desc) where published;

create table public.ascel_counters (key text primary key, value bigint not null);

-- ---------------------------------------------------------------------------------------------
-- Resource registry and the role permission matrix.
-- ---------------------------------------------------------------------------------------------
create table public.ascel_resources (
  name text primary key,
  table_name text not null,
  view_name text not null,
  owner_column text,
  writable boolean not null default true,
  founder_only boolean not null default false
);

insert into public.ascel_resources (name, table_name, view_name, owner_column, writable, founder_only) values
  ('leads', 'ascel_leads', 'ascel_v_leads', 'owner_id', true, false),
  ('customers', 'ascel_customers', 'ascel_v_customers', 'owner_id', true, false),
  ('services', 'ascel_services', 'ascel_v_services', null, true, false),
  ('quotations', 'ascel_quotations', 'ascel_v_quotations', 'owner_id', true, false),
  ('agreements', 'ascel_agreements', 'ascel_v_agreements', 'owner_id', true, false),
  ('projects', 'ascel_projects', 'ascel_v_projects', 'lead_id', true, false),
  ('tasks', 'ascel_tasks', 'ascel_v_tasks', null, true, false),
  ('invoices', 'ascel_invoices', 'ascel_v_invoices', null, true, true),
  ('payments', 'ascel_payments', 'ascel_v_payments', null, true, true),
  ('expenses', 'ascel_expenses', 'ascel_v_expenses', null, true, false),
  ('announcements', 'ascel_announcements', 'ascel_v_announcements', null, true, false),
  ('campaigns', 'ascel_campaigns', 'ascel_v_campaigns', null, true, false),
  ('approvals', 'ascel_approvals', 'ascel_v_approvals', null, false, false),
  ('settings', 'ascel_settings', 'ascel_v_settings', null, true, true),
  ('site_pages', 'ascel_site_pages', 'ascel_v_site_pages', null, true, false),
  ('site_posts', 'ascel_site_posts', 'ascel_v_site_posts', null, true, false);

create table public.ascel_role_permissions (
  resource text not null references public.ascel_resources (name),
  role text not null check (role in ('CTO', 'CFO', 'COO', 'CMO', 'Staff')),
  read_scope text not null check (read_scope in ('none', 'own', 'all')),
  write_scope text not null check (write_scope in ('none', 'own', 'all')),
  can_delete boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (resource, role)
);

-- The CEO always holds every permission and is not listed. Defaults can be changed by the CEO in the panel.
insert into public.ascel_role_permissions (resource, role, read_scope, write_scope, can_delete)
select r.resource, r.role, r.read_scope, r.write_scope, r.can_delete from (values
  ('leads', 'CTO', 'all', 'all', false), ('leads', 'CFO', 'all', 'all', false), ('leads', 'COO', 'all', 'all', true),
  ('leads', 'CMO', 'all', 'all', true), ('leads', 'Staff', 'own', 'own', false),
  ('customers', 'CTO', 'all', 'all', false), ('customers', 'CFO', 'all', 'all', false), ('customers', 'COO', 'all', 'all', false),
  ('customers', 'CMO', 'all', 'all', false), ('customers', 'Staff', 'own', 'own', false),
  ('services', 'CTO', 'all', 'all', false), ('services', 'CFO', 'all', 'none', false), ('services', 'COO', 'all', 'all', false),
  ('services', 'CMO', 'all', 'all', false), ('services', 'Staff', 'all', 'none', false),
  ('quotations', 'CTO', 'all', 'all', false), ('quotations', 'CFO', 'all', 'all', false), ('quotations', 'COO', 'all', 'all', false),
  ('quotations', 'CMO', 'all', 'all', false), ('quotations', 'Staff', 'own', 'own', false),
  ('agreements', 'CTO', 'all', 'all', false), ('agreements', 'CFO', 'all', 'all', false), ('agreements', 'COO', 'all', 'all', false),
  ('agreements', 'CMO', 'all', 'all', false), ('agreements', 'Staff', 'own', 'own', false),
  ('projects', 'CTO', 'all', 'all', false), ('projects', 'CFO', 'all', 'none', false), ('projects', 'COO', 'all', 'all', false),
  ('projects', 'CMO', 'all', 'none', false), ('projects', 'Staff', 'own', 'none', false),
  ('tasks', 'CTO', 'all', 'all', true), ('tasks', 'CFO', 'all', 'all', false), ('tasks', 'COO', 'all', 'all', true),
  ('tasks', 'CMO', 'all', 'all', false), ('tasks', 'Staff', 'own', 'own', false),
  ('invoices', 'CTO', 'all', 'none', false), ('invoices', 'CFO', 'all', 'all', true), ('invoices', 'COO', 'all', 'none', false),
  ('invoices', 'CMO', 'none', 'none', false),
  ('payments', 'CTO', 'all', 'none', false), ('payments', 'CFO', 'all', 'all', false), ('payments', 'COO', 'all', 'none', false),
  ('payments', 'CMO', 'none', 'none', false),
  ('expenses', 'CTO', 'all', 'own', false), ('expenses', 'CFO', 'all', 'all', true), ('expenses', 'COO', 'all', 'own', false),
  ('expenses', 'CMO', 'all', 'own', false), ('expenses', 'Staff', 'own', 'own', false),
  ('announcements', 'CTO', 'all', 'all', true), ('announcements', 'CFO', 'all', 'all', true), ('announcements', 'COO', 'all', 'all', true),
  ('announcements', 'CMO', 'all', 'all', true), ('announcements', 'Staff', 'all', 'none', false),
  ('campaigns', 'CTO', 'all', 'none', false), ('campaigns', 'CFO', 'all', 'none', false), ('campaigns', 'COO', 'all', 'none', false),
  ('campaigns', 'CMO', 'all', 'all', true), ('campaigns', 'Staff', 'all', 'none', false),
  ('approvals', 'CTO', 'all', 'none', false), ('approvals', 'CFO', 'all', 'none', false), ('approvals', 'COO', 'all', 'none', false),
  ('approvals', 'CMO', 'all', 'none', false), ('approvals', 'Staff', 'own', 'none', false),
  ('settings', 'CTO', 'all', 'none', false), ('settings', 'CFO', 'all', 'none', false), ('settings', 'COO', 'all', 'none', false),
  ('settings', 'CMO', 'all', 'none', false),
  ('site_pages', 'CTO', 'all', 'all', true), ('site_pages', 'CFO', 'all', 'none', false), ('site_pages', 'COO', 'all', 'none', false),
  ('site_pages', 'CMO', 'all', 'all', true), ('site_pages', 'Staff', 'none', 'none', false),
  ('site_posts', 'CTO', 'all', 'all', true), ('site_posts', 'CFO', 'all', 'none', false), ('site_posts', 'COO', 'all', 'none', false),
  ('site_posts', 'CMO', 'all', 'all', true), ('site_posts', 'Staff', 'none', 'none', false)
) as r (resource, role, read_scope, write_scope, can_delete);

insert into public.ascel_settings (key, value, public) values
  ('company', jsonb_build_object('legalName', 'AscelStack', 'stateCode', '19', 'state', 'West Bengal', 'gstin', null,
    'quoteValidityDays', 15, 'invoiceDueDays', 15), false),
  ('site.general', jsonb_build_object('siteName', 'AscelStack', 'tagline', '', 'contactEmail', null, 'contactPhone', null), true);

-- ---------------------------------------------------------------------------------------------
-- Read views. Each view shapes rows for the panel and exposes visible_to (members who own the row)
-- and search_text. Neither column leaves the database.
-- ---------------------------------------------------------------------------------------------
create view public.ascel_v_leads as
select l.id, l.company, l.contact, l.phone, l.email, l.city, l.source, l.service, l.value_paise as value, l.score, l.stage,
  m.display_name as owner, l.owner_id, l.next_follow_up, l.created_at::date as created, l.lost_reason, l.notes,
  l.customer_id, l.row_version as rev, l.created_at,
  array_remove(array[l.owner_id, l.created_by], null) as visible_to,
  concat_ws(' ', l.company, l.contact, l.email, l.phone, l.city, l.service, l.source) as search_text
from public.ascel_leads l left join public.ascel_members m on m.id = l.owner_id;

create view public.ascel_v_customers as
select c.id, c.name, c.contact, c.email, c.phone, c.gstin, c.state_code, c.city, c.address, c.services,
  coalesce(f.paid, 0) as lifetime, greatest(coalesce(f.billed, 0) - coalesce(f.paid, 0), 0) as outstanding,
  c.created_at::date as since, c.status, c.owner_id, m.display_name as owner, c.row_version as rev, c.created_at,
  array_remove(array[c.owner_id, c.created_by], null) as visible_to,
  concat_ws(' ', c.name, c.contact, c.email, c.phone, c.gstin, c.city) as search_text
from public.ascel_customers c
left join public.ascel_members m on m.id = c.owner_id
left join lateral (
  select
    (select sum(i.total_paise) from public.ascel_invoices i where i.customer_id = c.id and i.status = 'Issued') as billed,
    (select sum(p.amount_paise) from public.ascel_payments p join public.ascel_invoices i on i.id = p.invoice_id
      where i.customer_id = c.id) as paid
) f on true;

create view public.ascel_v_services as
select s.id, s.slug, s.name, s.category, s.billing, s.price_paise as price, s.min_price_paise as min_price,
  s.tax_bps / 100 as tax, s.version_label as version, s.active, s.published, s.show_price, s.summary, s.deliverables, s.sort,
  s.row_version as rev, s.created_at,
  array_remove(array[s.created_by], null) as visible_to,
  concat_ws(' ', s.name, s.category, s.slug) as search_text
from public.ascel_services s;

create view public.ascel_v_quotations as
select q.id, coalesce(q.number, 'DRAFT') as number, c.name as customer, q.customer_id, q.lead_id, m.display_name as owner,
  q.owner_id, q.total_paise as total, q.status, q.issued_on as issued, q.valid_until, q.revision as version,
  round(q.discount_bps / 100.0, 2) as discount, q.items, q.notes, q.subtotal_paise as subtotal,
  q.discount_paise as discount_amount, q.cgst_paise as cgst, q.sgst_paise as sgst, q.igst_paise as igst,
  q.place_of_supply, q.approved_at, q.row_version as rev, q.created_at,
  array_remove(array[q.owner_id, q.created_by], null) as visible_to,
  concat_ws(' ', q.number, c.name) as search_text
from public.ascel_quotations q
join public.ascel_customers c on c.id = q.customer_id
left join public.ascel_members m on m.id = q.owner_id;

create view public.ascel_v_agreements as
select a.id, coalesce(a.number, 'DRAFT') as number, c.name as customer, a.customer_id, a.quotation_id, a.template,
  a.value_paise as value, a.status, a.template_version, a.updated_at::date as updated, m.display_name as owner, a.owner_id,
  a.body, a.signed_on, a.row_version as rev, a.created_at,
  array_remove(array[a.owner_id, a.created_by], null) as visible_to,
  concat_ws(' ', a.number, c.name, a.template) as search_text
from public.ascel_agreements a
join public.ascel_customers c on c.id = a.customer_id
left join public.ascel_members m on m.id = a.owner_id;

create view public.ascel_v_projects as
select p.id, p.name, c.name as customer, p.customer_id, p.team as department, lm.display_name as lead, p.lead_id,
  coalesce((select array_agg(m.display_name order by m.display_name) from public.ascel_project_assignments a
    join public.ascel_members m on m.id = a.member_id where a.project_id = p.id), '{}') as team,
  p.progress, p.status, p.due_date as due, p.budget_paise as budget, p.cost_paise as cost, p.priority,
  p.row_version as rev, p.created_at,
  array_remove(array[p.lead_id, p.created_by], null)
    || coalesce((select array_agg(a.member_id) from public.ascel_project_assignments a where a.project_id = p.id), '{}')
    as visible_to,
  concat_ws(' ', p.name, c.name, p.team) as search_text
from public.ascel_projects p
left join public.ascel_customers c on c.id = p.customer_id
left join public.ascel_members lm on lm.id = p.lead_id;

create view public.ascel_v_tasks as
select t.id, t.number, t.title, p.name as project, t.project_id, m.display_name as assignee, t.assignee_id, t.status,
  t.priority, t.due_on as due, t.label, t.estimate_hours as estimate, b.number as blocked_by, t.blocked_by as blocked_by_id,
  t.row_version as rev, t.created_at,
  array_remove(array[t.assignee_id, t.created_by], null) as visible_to,
  concat_ws(' ', t.number, t.title, p.name, t.label) as search_text
from public.ascel_tasks t
left join public.ascel_projects p on p.id = t.project_id
left join public.ascel_members m on m.id = t.assignee_id
left join public.ascel_tasks b on b.id = t.blocked_by;

create view public.ascel_v_invoices as
select i.id, coalesce(i.number, 'DRAFT') as number, c.name as customer, i.customer_id, i.quotation_id,
  i.total_paise as amount, coalesce(pay.paid, 0) as paid, i.issued_on as issued, i.due_on as due,
  case
    when i.status in ('Draft', 'Cancelled') then i.status
    when coalesce(pay.paid, 0) >= i.total_paise then 'Paid'
    when i.due_on < current_date then 'Overdue'
    when coalesce(pay.paid, 0) > 0 then 'Partially paid'
    else 'Unpaid'
  end as status,
  i.status as lifecycle, coalesce(i.method, pay.last_method) as method, i.items,
  round(i.discount_bps / 100.0, 2) as discount, i.notes, i.subtotal_paise as subtotal, i.discount_paise as discount_amount,
  i.cgst_paise as cgst, i.sgst_paise as sgst, i.igst_paise as igst, i.place_of_supply,
  i.row_version as rev, i.created_at,
  array_remove(array[i.created_by], null) as visible_to,
  concat_ws(' ', i.number, c.name) as search_text
from public.ascel_invoices i
join public.ascel_customers c on c.id = i.customer_id
left join lateral (
  select sum(p.amount_paise) as paid, (array_agg(p.method order by p.received_on desc, p.created_at desc))[1] as last_method
  from public.ascel_payments p where p.invoice_id = i.id
) pay on true;

create view public.ascel_v_payments as
select p.id, p.invoice_id, i.number as invoice, c.name as customer, p.amount_paise as amount, p.received_on, p.method,
  p.reference, p.row_version as rev, p.created_at,
  array_remove(array[p.created_by], null) as visible_to,
  concat_ws(' ', i.number, c.name, p.reference, p.method) as search_text
from public.ascel_payments p
join public.ascel_invoices i on i.id = p.invoice_id
join public.ascel_customers c on c.id = i.customer_id;

create view public.ascel_v_expenses as
select e.id, e.spent_on as date, e.category, e.vendor, e.amount_paise as amount, e.recurring, e.status,
  m.display_name as by, e.notes, e.row_version as rev, e.created_at,
  array_remove(array[e.created_by], null) as visible_to,
  concat_ws(' ', e.vendor, e.category, e.notes) as search_text
from public.ascel_expenses e left join public.ascel_members m on m.id = e.created_by;

create view public.ascel_v_announcements as
select a.id, a.title, a.body, m.display_name as author, a.created_at::date as date, a.audience, a.pinned,
  a.row_version as rev, a.created_at,
  array_remove(array[a.created_by], null) as visible_to,
  concat_ws(' ', a.title, a.body, a.audience) as search_text
from public.ascel_announcements a left join public.ascel_members m on m.id = a.created_by;

create view public.ascel_v_campaigns as
select c.id, c.name, c.channel, c.status, c.spend_paise as spend, c.budget_paise as budget, c.leads,
  case when c.leads > 0 then c.spend_paise / c.leads else 0 end as cpl, c.conversions as conv, c.starts_on, c.ends_on,
  c.row_version as rev, c.created_at,
  array_remove(array[c.created_by], null) as visible_to,
  concat_ws(' ', c.name, c.channel) as search_text
from public.ascel_campaigns c;

create view public.ascel_v_approvals as
select a.id, a.kind as type, a.title, m.display_name as requester, a.requested_by, a.amount_paise as amount, a.detail,
  a.created_at as submitted, a.required,
  coalesce((select array_agg(vm.display_name order by v.created_at) from public.ascel_approval_votes v
    join public.ascel_members vm on vm.id = v.member_id where v.approval_id = a.id and v.decision = 'approve'), '{}') as approvals,
  a.status, a.subject_resource, a.subject_id, a.decided_at, 1 as rev, a.created_at,
  array_remove(array[a.requested_by], null) as visible_to,
  concat_ws(' ', a.kind, a.title, a.detail) as search_text
from public.ascel_approvals a left join public.ascel_members m on m.id = a.requested_by;

create view public.ascel_v_settings as
select s.id, s.key, s.value, s.public, s.updated_at, s.row_version as rev, s.created_at,
  array_remove(array[s.created_by], null) as visible_to, s.key as search_text
from public.ascel_settings s;

create view public.ascel_v_site_pages as
select p.id, p.slug, p.title, p.summary, p.body, p.seo, p.published, p.published_at, p.updated_at,
  p.row_version as rev, p.created_at,
  array_remove(array[p.created_by], null) as visible_to,
  concat_ws(' ', p.slug, p.title, p.summary) as search_text
from public.ascel_site_pages p;

create view public.ascel_v_site_posts as
select p.id, p.slug, p.title, p.excerpt, p.body, p.cover_url, p.tags, p.published, p.published_at, p.updated_at,
  m.display_name as author, p.row_version as rev, p.created_at,
  array_remove(array[p.created_by], null) as visible_to,
  concat_ws(' ', p.slug, p.title, p.excerpt) as search_text
from public.ascel_site_posts p left join public.ascel_members m on m.id = p.created_by;

-- ---------------------------------------------------------------------------------------------
-- Business rules.
-- ---------------------------------------------------------------------------------------------
create function public.ascel_actor() returns public.ascel_members language sql stable set search_path = '' as $$
  select * from public.ascel_members where id = nullif(current_setting('ascel.actor', true), '')::uuid;
$$;

create function public.ascel_approving() returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('ascel.approving', true), '') = 'on';
$$;

create function public.ascel_assign_number() returns trigger language plpgsql set search_path = '' as $$
declare
  counter_key text := tg_argv[0] || case when tg_argv[1] = 'year' then '-' || to_char(now(), 'YYYY') else '' end;
  next_value bigint;
begin
  insert into public.ascel_counters (key, value) values (counter_key, 1)
    on conflict (key) do update set value = public.ascel_counters.value + 1 returning value into next_value;
  new.number := counter_key || '-' || lpad(next_value::text, 4, '0');
  return new;
end;
$$;

create trigger ascel_10_number before insert on public.ascel_quotations
  for each row execute function public.ascel_assign_number('ASC-Q', 'year');
create trigger ascel_10_number before insert on public.ascel_agreements
  for each row execute function public.ascel_assign_number('ASC-AG', 'year');
create trigger ascel_10_number before insert on public.ascel_invoices
  for each row execute function public.ascel_assign_number('ASC-INV', 'year');
create trigger ascel_10_number before insert on public.ascel_tasks
  for each row execute function public.ascel_assign_number('ASC', 'none');

-- GST totals for quotations and invoices. Items: [{ serviceId?, name, description?, qty, unit (paise), tax (percent) }].
-- Discount applies to each line; tax is computed per line on the discounted amount and rounded to the paisa.
-- Supply within the company's state splits tax into CGST + SGST, otherwise IGST.
create function public.ascel_document_totals() returns trigger language plpgsql set search_path = '' as $$
declare
  company_state text;
  item jsonb;
  quantity bigint;
  unit bigint;
  tax_bps integer;
  line bigint;
  net bigint;
  tax bigint;
  subtotal bigint := 0;
  discount bigint := 0;
  cgst bigint := 0;
  sgst bigint := 0;
  igst bigint := 0;
begin
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) > 100 then
    raise exception using errcode = 'P0001', message = 'invalid_items';
  end if;
  company_state := coalesce((select value ->> 'stateCode' from public.ascel_settings where key = 'company'), '19');
  select coalesce(c.state_code, left(c.gstin, 2), company_state) into new.place_of_supply
    from public.ascel_customers c where c.id = new.customer_id;
  for item in select value from jsonb_array_elements(new.items) loop
    if jsonb_typeof(item) <> 'object' or jsonb_typeof(item -> 'qty') <> 'number' or jsonb_typeof(item -> 'unit') <> 'number'
      or jsonb_typeof(item -> 'tax') <> 'number' then
      raise exception using errcode = 'P0001', message = 'invalid_items';
    end if;
    quantity := (item ->> 'qty')::bigint;
    unit := (item ->> 'unit')::bigint;
    tax_bps := ((item ->> 'tax')::numeric * 100)::integer;
    if quantity not between 1 and 100000 or unit not between 0 and 1000000000000 or tax_bps not in (0, 500, 1200, 1800, 2800) then
      raise exception using errcode = 'P0001', message = 'invalid_items';
    end if;
    line := quantity * unit;
    net := line - (line::numeric * new.discount_bps / 10000)::bigint;
    tax := round(net::numeric * tax_bps / 10000)::bigint;
    subtotal := subtotal + line;
    discount := discount + (line - net);
    if new.place_of_supply = company_state then
      cgst := cgst + tax / 2;
      sgst := sgst + (tax - tax / 2);
    else
      igst := igst + tax;
    end if;
  end loop;
  new.subtotal_paise := subtotal;
  new.discount_paise := discount;
  new.cgst_paise := cgst;
  new.sgst_paise := sgst;
  new.igst_paise := igst;
  new.total_paise := subtotal - discount + cgst + sgst + igst;
  return new;
end;
$$;

create trigger ascel_20_totals before insert or update on public.ascel_quotations
  for each row execute function public.ascel_document_totals();
create trigger ascel_20_totals before insert or update on public.ascel_invoices
  for each row execute function public.ascel_document_totals();

-- Quotations above the author's discount limit, or below a catalogue minimum price, need a founder's approval.
-- A quotation cannot be sent, accepted or converted while it needs approval. Approval is cleared by any edit.
create function public.ascel_quotation_rules() returns trigger language plpgsql set search_path = '' as $$
declare
  actor public.ascel_members := public.ascel_actor();
  edited boolean := tg_op = 'UPDATE' and (new.items is distinct from old.items or new.discount_bps <> old.discount_bps
    or new.customer_id <> old.customer_id);
  limit_bps integer;
  below_minimum boolean;
begin
  if edited and old.status in ('Sent', 'Accepted', 'Converted') then
    raise exception using errcode = 'P0001', message = 'quotation_locked';
  end if;
  if public.ascel_approving() then
    if new.status = 'Approved' then new.approved_at := now(); end if;
    return new;
  end if;
  new.approved_at := case when tg_op = 'INSERT' or edited then null else old.approved_at end;

  limit_bps := coalesce(actor.discount_limit_bps, case when actor.role = 'Staff' or actor.id is null then 0 else 10000 end);
  select exists (
    select 1 from jsonb_array_elements(new.items) i
    join public.ascel_services s on s.id::text = i ->> 'serviceId'
    where (i ->> 'unit')::bigint < s.min_price_paise
  ) into below_minimum;

  if (new.discount_bps > limit_bps or below_minimum) and new.approved_at is null then
    if new.status in ('Approved', 'Sent', 'Accepted', 'Converted') then new.status := 'Pending Approval'; end if;
  elsif new.status = 'Pending Approval' then
    new.status := 'Approved';
  end if;
  if new.status = 'Sent' then
    new.issued_on := coalesce(new.issued_on, current_date);
    new.valid_until := coalesce(new.valid_until, new.issued_on + coalesce((select (value ->> 'quoteValidityDays')::integer
      from public.ascel_settings where key = 'company'), 15));
  end if;
  return new;
end;
$$;

create trigger ascel_30_rules before insert or update on public.ascel_quotations
  for each row execute function public.ascel_quotation_rules();

create function public.ascel_request_approval(p_kind text, p_resource text, p_subject uuid, p_title text, p_detail text,
  p_amount bigint, p_required integer) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.ascel_approvals where subject_id = p_subject and status = 'Pending') then
    insert into public.ascel_approvals (kind, subject_resource, subject_id, title, detail, amount_paise, requested_by, required)
      values (p_kind, p_resource, p_subject, p_title, p_detail, p_amount, (public.ascel_actor()).id, p_required);
  end if;
end;
$$;

create function public.ascel_quotation_requests() returns trigger language plpgsql set search_path = '' as $$
begin
  if public.ascel_approving() then return null; end if;
  if new.status = 'Pending Approval' then
    perform public.ascel_request_approval('Quotation discount', 'quotations', new.id,
      new.number || ' · ' || (select name from public.ascel_customers where id = new.customer_id),
      format('Discount of %s%% or a price below the catalogue minimum needs approval.', round(new.discount_bps / 100.0, 2)),
      new.total_paise, 1);
  else
    update public.ascel_approvals set status = 'Cancelled', decided_at = now()
      where subject_id = new.id and status = 'Pending';
  end if;
  return null;
end;
$$;

create trigger ascel_40_requests after insert or update on public.ascel_quotations
  for each row execute function public.ascel_quotation_requests();

-- Issued invoices are immutable apart from cancellation; drafts may be deleted, issued invoices may not.
create function public.ascel_invoice_rules() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'Draft' or exists (select 1 from public.ascel_payments where invoice_id = old.id) then
      raise exception using errcode = 'P0001', message = 'invoice_locked';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'Draft' then
    if new.items is distinct from old.items or new.discount_bps <> old.discount_bps or new.customer_id <> old.customer_id
      or new.issued_on is distinct from old.issued_on or (old.status = 'Cancelled' and new.status <> 'Cancelled')
      or new.status = 'Draft' then
      raise exception using errcode = 'P0001', message = 'invoice_locked';
    end if;
  end if;
  if new.status = 'Issued' then
    new.issued_on := coalesce(new.issued_on, current_date);
    new.due_on := coalesce(new.due_on, new.issued_on + coalesce((select (value ->> 'invoiceDueDays')::integer
      from public.ascel_settings where key = 'company'), 15));
  end if;
  return new;
end;
$$;

create trigger ascel_30_rules before update or delete on public.ascel_invoices
  for each row execute function public.ascel_invoice_rules();
create trigger ascel_30_issue before insert on public.ascel_invoices
  for each row execute function public.ascel_invoice_rules();

create function public.ascel_payment_rules() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.ascel_invoices where id = new.invoice_id and status = 'Issued') then
    raise exception using errcode = 'P0001', message = 'invoice_not_issued';
  end if;
  return new;
end;
$$;

create trigger ascel_30_rules before insert or update on public.ascel_payments
  for each row execute function public.ascel_payment_rules();

-- Expenses: the CEO and CFO may record expenses below ₹1,00,000 as approved. Every other expense waits for
-- approval; ₹1,00,000 and above needs two founders. Status changes only through the approval center.
create function public.ascel_expense_rules() returns trigger language plpgsql set search_path = '' as $$
declare
  actor public.ascel_members := public.ascel_actor();
begin
  if public.ascel_approving() then return new; end if;
  if tg_op = 'INSERT' then
    if not (actor.role in ('CEO', 'CFO') and new.amount_paise < 10000000 and new.status = 'Approved') then
      new.status := 'Pending';
    end if;
  elsif new.status <> old.status or (old.status <> 'Pending' and (new.amount_paise <> old.amount_paise
    or new.vendor <> old.vendor or new.spent_on <> old.spent_on)) then
    raise exception using errcode = 'P0001', message = 'expense_locked';
  end if;
  return new;
end;
$$;

create trigger ascel_30_rules before insert or update on public.ascel_expenses
  for each row execute function public.ascel_expense_rules();

create function public.ascel_expense_requests() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'Pending' and not public.ascel_approving() then
    perform public.ascel_request_approval('Expense', 'expenses', new.id, new.vendor || ' · ' || new.category,
      coalesce(new.notes, ''), new.amount_paise, case when new.amount_paise >= 10000000 then 2 else 1 end);
  end if;
  return null;
end;
$$;

create trigger ascel_40_requests after insert on public.ascel_expenses
  for each row execute function public.ascel_expense_requests();

create function public.ascel_published_at() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.published and (tg_op = 'INSERT' or not old.published) then new.published_at := now(); end if;
  if not new.published then new.published_at := null; end if;
  return new;
end;
$$;

create trigger ascel_30_publish before insert or update on public.ascel_site_pages
  for each row execute function public.ascel_published_at();
create trigger ascel_30_publish before insert or update on public.ascel_site_posts
  for each row execute function public.ascel_published_at();

-- ---------------------------------------------------------------------------------------------
-- Authorization helpers.
-- ---------------------------------------------------------------------------------------------
create function public.ascel_scope(p_role text, p_resource text, p_kind text)
returns text language sql stable set search_path = '' as $$
  select case
    when r.name is null then 'none'
    when p_kind <> 'read' and not r.writable then 'none'
    when p_role = 'CEO' then 'all'
    when p_role = 'Staff' and r.founder_only then 'none'
    else coalesce((select case p_kind
        when 'read' then p.read_scope
        when 'write' then p.write_scope
        when 'delete' then case when p.can_delete then p.write_scope else 'none' end
      end
      from public.ascel_role_permissions p where p.resource = r.name and p.role = p_role), 'none')
  end
  from (select 1) one left join public.ascel_resources r on r.name = p_resource;
$$;

create function public.ascel_begin(p_token_hash text) returns public.ascel_members
language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
begin
  if member.id is not null then
    perform set_config('ascel.actor', member.id::text, true);
    perform set_config('ascel.approving', 'off', true);
  end if;
  return member;
end;
$$;

create function public.ascel_columns(p_table text, p_data jsonb) returns text
language sql stable set search_path = '' as $$
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum)
  from pg_catalog.pg_attribute a
  where a.attrelid = ('public.' || quote_ident(p_table))::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('id', 'created_by', 'created_at', 'updated_at', 'row_version')
    and p_data ? a.attname;
$$;

create function public.ascel_visible(p_view text, p_id uuid, p_member uuid) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  visible boolean;
begin
  execute format('select $2 = any(v.visible_to) from public.%I v where v.id = $1', p_view) into visible using p_id, p_member;
  return coalesce(visible, false);
end;
$$;

create function public.ascel_record(p_view text, p_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  record jsonb;
begin
  execute format('select to_jsonb(v) - ''visible_to'' - ''search_text'' from public.%I v where v.id = $1', p_view)
    into record using p_id;
  return record;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Panel RPCs.
-- ---------------------------------------------------------------------------------------------
create function public.ascel_records_list(p_token_hash text, p_resource text, p_limit integer,
  p_before_at timestamptz, p_before_id uuid, p_search text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  registry public.ascel_resources;
  scope text;
  records jsonb;
begin
  if member.id is null then return null; end if;
  select * into registry from public.ascel_resources where name = p_resource;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  scope := public.ascel_scope(member.role, p_resource, 'read');
  if scope = 'none' then return jsonb_build_object('status', 'denied'); end if;
  execute format($sql$
    select coalesce(jsonb_agg(to_jsonb(r) - 'visible_to' - 'search_text' order by r.created_at desc, r.id desc), '[]'::jsonb)
    from (
      select v.* from public.%I v
      where ($1 = 'all' or $2 = any(v.visible_to))
        and ($3::timestamptz is null or (v.created_at, v.id) < ($3, $4))
        and ($5::text is null or strpos(lower(v.search_text), lower($5)) > 0)
      order by v.created_at desc, v.id desc
      limit $6
    ) r
  $sql$, registry.view_name)
  into records using scope, member.id, p_before_at, p_before_id, p_search, least(greatest(p_limit, 1), 201);
  return jsonb_build_object('status', 'ok', 'records', records);
end;
$$;

create function public.ascel_records_get(p_token_hash text, p_resource text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  registry public.ascel_resources;
  scope text;
  record jsonb;
begin
  if member.id is null then return null; end if;
  select * into registry from public.ascel_resources where name = p_resource;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  scope := public.ascel_scope(member.role, p_resource, 'read');
  if scope = 'none' then return jsonb_build_object('status', 'denied'); end if;
  record := public.ascel_record(registry.view_name, p_id);
  if record is null or (scope = 'own' and not public.ascel_visible(registry.view_name, p_id, member.id)) then
    return jsonb_build_object('status', 'missing');
  end if;
  return jsonb_build_object('status', 'ok', 'record', record);
end;
$$;

-- p_version null creates the record with the caller-chosen id; otherwise it must equal the stored row version.
create function public.ascel_records_save(p_token_hash text, p_resource text, p_id uuid, p_data jsonb, p_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  registry public.ascel_resources;
  scope text;
  data jsonb := coalesce(p_data, '{}'::jsonb) - array['id', 'created_by', 'created_at', 'updated_at', 'row_version'];
  current_version integer;
  columns text;
  action text;
  reason text;
begin
  if member.id is null then return null; end if;
  select * into registry from public.ascel_resources where name = p_resource;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  scope := public.ascel_scope(member.role, p_resource, 'write');
  if scope = 'none' or jsonb_typeof(data) <> 'object' then return jsonb_build_object('status', 'denied'); end if;

  execute format('select row_version from public.%I where id = $1 for update', registry.table_name)
    into current_version using p_id;

  begin
    if current_version is null then
      if p_version is not null then return jsonb_build_object('status', 'missing'); end if;
      if scope = 'own' then
        if registry.owner_column is not null then
          data := data || jsonb_build_object(registry.owner_column, member.id);
        elsif p_resource = 'tasks' and data ->> 'assignee_id' is distinct from member.id::text then
          return jsonb_build_object('status', 'denied');
        end if;
      end if;
      data := data || jsonb_build_object('id', p_id, 'created_by', member.id);
      columns := public.ascel_columns(registry.table_name, data);
      columns := 'id, created_by' || coalesce(', ' || columns, '');
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)',
        registry.table_name, columns, columns, registry.table_name) using data;
      action := p_resource || '.created';
    else
      if p_version is null or p_version <> current_version then return jsonb_build_object('status', 'conflict'); end if;
      if scope = 'own' then
        if not public.ascel_visible(registry.view_name, p_id, member.id) then return jsonb_build_object('status', 'missing'); end if;
        if registry.owner_column is not null then data := data - registry.owner_column; end if;
        if p_resource = 'tasks' then data := data - 'assignee_id'; end if;
      end if;
      columns := public.ascel_columns(registry.table_name, data);
      if columns is not null then
        execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $1)),
          updated_at = now(), row_version = t.row_version + 1 where t.id = $2',
          registry.table_name, columns, columns) using data, p_id;
      end if;
      action := p_resource || '.updated';
    end if;
  exception
    when raise_exception then
      get stacked diagnostics reason = message_text;
      return jsonb_build_object('status', 'invalid', 'reason', reason);
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
      or datetime_field_overflow or numeric_value_out_of_range or invalid_datetime_format or string_data_right_truncation then
      return jsonb_build_object('status', 'invalid', 'reason', 'invalid_input');
    when unique_violation then
      return jsonb_build_object('status', 'conflict');
  end;

  insert into public.ascel_audit (actor_id, action, subject_id, resource, data)
    values (member.id, action, p_id, p_resource, data - array['body', 'items', 'value']);
  return jsonb_build_object('status', 'saved', 'record', public.ascel_record(registry.view_name, p_id));
end;
$$;

create function public.ascel_records_delete(p_token_hash text, p_resource text, p_id uuid, p_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  registry public.ascel_resources;
  scope text;
  snapshot jsonb;
  current_version integer;
  reason text;
begin
  if member.id is null then return null; end if;
  select * into registry from public.ascel_resources where name = p_resource;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  scope := public.ascel_scope(member.role, p_resource, 'delete');
  if scope = 'none' then return jsonb_build_object('status', 'denied'); end if;
  execute format('select row_version from public.%I where id = $1 for update', registry.table_name)
    into current_version using p_id;
  if current_version is null or (scope = 'own' and not public.ascel_visible(registry.view_name, p_id, member.id)) then
    return jsonb_build_object('status', 'missing');
  end if;
  if p_version is distinct from current_version then return jsonb_build_object('status', 'conflict'); end if;
  snapshot := public.ascel_record(registry.view_name, p_id);
  begin
    execute format('delete from public.%I where id = $1', registry.table_name) using p_id;
  exception
    when raise_exception then
      get stacked diagnostics reason = message_text;
      return jsonb_build_object('status', 'invalid', 'reason', reason);
    when foreign_key_violation then
      return jsonb_build_object('status', 'invalid', 'reason', 'record_in_use');
  end;
  insert into public.ascel_audit (actor_id, action, subject_id, resource, data)
    values (member.id, p_resource || '.deleted', p_id, p_resource, snapshot);
  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.ascel_decide_approval(p_token_hash text, p_id uuid, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  approval public.ascel_approvals;
  approve_count integer;
  outcome text;
begin
  if member.id is null then return null; end if;
  if member.role = 'Staff' or p_decision not in ('approve', 'reject') then return jsonb_build_object('status', 'denied'); end if;
  select * into approval from public.ascel_approvals where id = p_id for update;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  if approval.status <> 'Pending' then return jsonb_build_object('status', 'conflict'); end if;
  if approval.requested_by = member.id then return jsonb_build_object('status', 'denied'); end if;

  insert into public.ascel_approval_votes (approval_id, member_id, decision, note)
    values (p_id, member.id, p_decision, nullif(btrim(p_note), '')) on conflict do nothing;
  if not found then return jsonb_build_object('status', 'conflict'); end if;

  select count(*) into approve_count from public.ascel_approval_votes where approval_id = p_id and decision = 'approve';
  outcome := case when p_decision = 'reject' then 'Rejected' when approve_count >= approval.required then 'Approved' end;

  if outcome is not null then
    update public.ascel_approvals set status = outcome, decided_at = now() where id = p_id;
    perform set_config('ascel.approving', 'on', true);
    if approval.subject_resource = 'quotations' then
      update public.ascel_quotations
        set status = case outcome when 'Approved' then 'Approved' else 'Draft' end,
            updated_at = now(), row_version = row_version + 1
        where id = approval.subject_id and status = 'Pending Approval';
    elsif approval.subject_resource = 'expenses' then
      update public.ascel_expenses set status = outcome, updated_at = now(), row_version = row_version + 1
        where id = approval.subject_id and status = 'Pending';
    end if;
    perform set_config('ascel.approving', 'off', true);
  end if;

  insert into public.ascel_audit (actor_id, action, subject_id, resource, data)
    values (member.id, 'approval.' || p_decision, p_id, 'approvals',
      jsonb_build_object('subject', approval.subject_id, 'outcome', coalesce(outcome, 'Pending')));
  return jsonb_build_object('status', 'saved', 'record', public.ascel_record('ascel_v_approvals', p_id));
end;
$$;

create function public.ascel_dashboard(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  scope text;
  result jsonb;
begin
  if member.id is null then return null; end if;
  result := jsonb_build_object('member', jsonb_build_object('id', member.id, 'name', member.display_name, 'role', member.role));

  scope := public.ascel_scope(member.role, 'leads', 'read');
  if scope <> 'none' then
    result := result || jsonb_build_object('leads', (
      select jsonb_build_object(
        'open', count(*) filter (where v.stage not in ('Lost', 'Converted')),
        'pipeline', coalesce(sum(v.value) filter (where v.stage not in ('Lost', 'Converted')), 0),
        'converted', count(*) filter (where v.stage = 'Converted'),
        'lost', count(*) filter (where v.stage = 'Lost'),
        'dueToday', count(*) filter (where v.next_follow_up <= current_date and v.stage not in ('Lost', 'Converted')),
        'byStage', coalesce((select jsonb_object_agg(s.stage, s.n) from (select x.stage, count(*) n from public.ascel_v_leads x
          where scope = 'all' or member.id = any(x.visible_to) group by x.stage) s), '{}'::jsonb),
        'bySource', coalesce((select jsonb_agg(jsonb_build_object('name', s.source, 'value', s.n) order by s.n desc)
          from (select x.source, count(*) n from public.ascel_v_leads x
          where scope = 'all' or member.id = any(x.visible_to) group by x.source) s), '[]'::jsonb))
      from public.ascel_v_leads v where scope = 'all' or member.id = any(v.visible_to)));
  end if;

  if public.ascel_scope(member.role, 'invoices', 'read') = 'all' then
    result := result || jsonb_build_object('finance', jsonb_build_object(
      'outstanding', coalesce((select sum(greatest(v.amount - v.paid, 0)) from public.ascel_v_invoices v
        where v.lifecycle = 'Issued'), 0),
      'overdue', (select count(*) from public.ascel_v_invoices v where v.status = 'Overdue'),
      'collectedThisMonth', coalesce((select sum(p.amount_paise) from public.ascel_payments p
        where date_trunc('month', p.received_on::timestamp) = date_trunc('month', current_date::timestamp)), 0),
      'months', (select jsonb_agg(jsonb_build_object(
          'month', to_char(m, 'Mon'), 'start', m::date,
          'revenue', coalesce((select sum(p.amount_paise) from public.ascel_payments p
            where date_trunc('month', p.received_on::timestamp) = m), 0),
          'invoiced', coalesce((select sum(i.total_paise) from public.ascel_invoices i
            where i.status = 'Issued' and date_trunc('month', i.issued_on::timestamp) = m), 0),
          'expenses', coalesce((select sum(e.amount_paise) from public.ascel_expenses e
            where e.status = 'Approved' and date_trunc('month', e.spent_on::timestamp) = m), 0)) order by m)
        from generate_series(date_trunc('month', current_date::timestamp) - interval '11 months',
          date_trunc('month', current_date::timestamp), interval '1 month') m)));
  end if;

  scope := public.ascel_scope(member.role, 'projects', 'read');
  if scope <> 'none' then
    result := result || jsonb_build_object('projects', coalesce((select jsonb_object_agg(s.status, s.n) from (
      select v.status, count(*) n from public.ascel_v_projects v where scope = 'all' or member.id = any(v.visible_to)
      group by v.status) s), '{}'::jsonb));
  end if;

  scope := public.ascel_scope(member.role, 'tasks', 'read');
  if scope <> 'none' then
    result := result || jsonb_build_object('tasks', (select jsonb_build_object(
        'open', count(*) filter (where v.status <> 'Done'),
        'overdue', count(*) filter (where v.status <> 'Done' and v.due < current_date),
        'mine', count(*) filter (where v.status <> 'Done' and v.assignee_id = member.id))
      from public.ascel_v_tasks v where scope = 'all' or member.id = any(v.visible_to)));
  end if;

  scope := public.ascel_scope(member.role, 'approvals', 'read');
  if scope <> 'none' then
    result := result || jsonb_build_object('approvals', (select count(*) from public.ascel_v_approvals v
      where v.status = 'Pending' and (scope = 'all' or member.id = any(v.visible_to))
        and not exists (select 1 from public.ascel_approval_votes x where x.approval_id = v.id and x.member_id = member.id)));
  end if;

  scope := public.ascel_scope(member.role, 'customers', 'read');
  if scope <> 'none' then
    result := result || jsonb_build_object('customers', (select count(*) from public.ascel_v_customers v
      where v.status <> 'Inactive' and (scope = 'all' or member.id = any(v.visible_to))));
  end if;
  return result;
end;
$$;

-- Members: everyone sees the directory; founders also see contact and control fields.
-- The CEO and COO can invite, edit and deactivate staff. Founder accounts are provisioned by an operator.
create function public.ascel_members_list(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
begin
  if member.id is null then return null; end if;
  return jsonb_build_object('status', 'ok', 'members', (
    select coalesce(jsonb_agg(case when member.role = 'Staff'
        then jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role, 'title', m.title,
          'department', m.department, 'active', m.active)
        else jsonb_build_object('id', m.id, 'name', m.display_name, 'email', m.email, 'role', m.role, 'title', m.title,
          'department', m.department, 'active', m.active, 'invited', m.clerk_user_id is null,
          'discountLimit', round(coalesce(m.discount_limit_bps, case when m.role = 'Staff' then 0 else 10000 end) / 100.0, 2),
          'devices', (select count(*) from public.ascel_devices d where d.member_id = m.id and d.status = 'approved'),
          'joined', m.created_at::date, 'rev', m.row_version)
      end order by m.role <> 'Staff' desc, m.display_name), '[]'::jsonb)
    from public.ascel_members m where member.role <> 'Staff' or m.active));
end;
$$;

create function public.ascel_member_save(p_token_hash text, p_id uuid, p_email text, p_name text, p_title text,
  p_department text, p_discount_limit_bps integer, p_active boolean, p_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  target public.ascel_members;
begin
  if member.id is null then return null; end if;
  if member.role not in ('CEO', 'COO') then return jsonb_build_object('status', 'denied'); end if;
  perform pg_advisory_xact_lock(1402698504);
  select * into target from public.ascel_members where id = p_id for update;
  if not found then
    if p_version is not null then return jsonb_build_object('status', 'missing'); end if;
    begin
      insert into public.ascel_members (id, email, display_name, role, title, department, discount_limit_bps, active)
        values (p_id, p_email, p_name, 'Staff', p_title, p_department, p_discount_limit_bps, coalesce(p_active, true));
    exception
      when unique_violation then return jsonb_build_object('status', 'conflict');
      when check_violation or not_null_violation then return jsonb_build_object('status', 'invalid', 'reason', 'invalid_input');
    end;
    insert into public.ascel_audit (actor_id, action, subject_id, resource, data)
      values (member.id, 'member.invited', p_id, 'members', jsonb_build_object('email', p_email));
  else
    if target.role <> 'Staff' then return jsonb_build_object('status', 'denied'); end if;
    if p_version is distinct from target.row_version then return jsonb_build_object('status', 'conflict'); end if;
    begin
      update public.ascel_members set
        display_name = coalesce(p_name, display_name),
        title = coalesce(p_title, title),
        department = coalesce(p_department, department),
        discount_limit_bps = coalesce(p_discount_limit_bps, discount_limit_bps),
        active = coalesce(p_active, active),
        row_version = row_version + 1
      where id = p_id;
    exception
      when check_violation or not_null_violation then return jsonb_build_object('status', 'invalid', 'reason', 'invalid_input');
    end;
    if p_active is false then
      delete from public.ascel_sessions s using public.ascel_devices d where d.id = s.device_id and d.member_id = p_id;
    end if;
    insert into public.ascel_audit (actor_id, action, subject_id, related_member_id, resource, data)
      values (member.id, case when p_active is false then 'member.deactivated' else 'member.updated' end, p_id, p_id, 'members',
        jsonb_strip_nulls(jsonb_build_object('title', p_title, 'department', p_department,
          'discountLimitBps', p_discount_limit_bps, 'active', p_active)));
  end if;
  return jsonb_build_object('status', 'saved');
end;
$$;

-- An invited member (no Clerk user yet) is bound to the first verified Clerk account with the same email.
create or replace function public.ascel_authorize_handoff(p_id uuid, p_clerk_user_id text, p_email text, p_founder_role text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  handoff public.ascel_handoffs;
  member public.ascel_members;
  device public.ascel_devices;
begin
  select * into handoff from public.ascel_handoffs
    where id = p_id and expires_at > clock_timestamp() and consumed_at is null for update;
  if not found then return 'expired'; end if;
  if handoff.member_id is not null then return 'already_authorized'; end if;

  select * into member from public.ascel_members where email = p_email and active for update;
  if not found or (member.role <> 'Staff' and member.role is distinct from p_founder_role) then return 'denied'; end if;
  if member.clerk_user_id is null then
    if exists (select 1 from public.ascel_members where clerk_user_id = p_clerk_user_id) then return 'denied'; end if;
    update public.ascel_members set clerk_user_id = p_clerk_user_id where id = member.id;
    insert into public.ascel_audit (actor_id, action, subject_id, resource) values (member.id, 'member.joined', member.id, 'members');
  elsif member.clerk_user_id <> p_clerk_user_id then
    return 'denied';
  end if;

  insert into public.ascel_devices (member_id, key_hash, label, platform)
    values (member.id, handoff.key_hash, handoff.label, handoff.platform)
    on conflict (member_id, key_hash) do nothing;
  select * into device from public.ascel_devices where member_id = member.id and key_hash = handoff.key_hash for share;
  if device.status = 'revoked' then return 'denied'; end if;

  update public.ascel_handoffs set member_id = member.id, device_id = device.id where id = p_id;
  insert into public.ascel_audit (actor_id, action, subject_id) values (member.id, 'device.handoff_authorized', device.id);
  return 'authorized';
end;
$$;

create function public.ascel_permissions_get(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
begin
  if member.id is null then return null; end if;
  if member.role = 'Staff' then return jsonb_build_object('status', 'denied'); end if;
  return jsonb_build_object('status', 'ok', 'resources', (
    select jsonb_agg(jsonb_build_object('name', r.name, 'writable', r.writable, 'founderOnly', r.founder_only) order by r.name)
    from public.ascel_resources r),
    'permissions', (select jsonb_agg(jsonb_build_object('resource', p.resource, 'role', p.role, 'read', p.read_scope,
      'write', p.write_scope, 'delete', p.can_delete) order by p.resource, p.role) from public.ascel_role_permissions p));
end;
$$;

create function public.ascel_permissions_set(p_token_hash text, p_resource text, p_role text, p_read text, p_write text,
  p_delete boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
  registry public.ascel_resources;
begin
  if member.id is null then return null; end if;
  if member.role <> 'CEO' then return jsonb_build_object('status', 'denied'); end if;
  select * into registry from public.ascel_resources where name = p_resource;
  if not found or p_role not in ('CTO', 'CFO', 'COO', 'CMO', 'Staff') or p_read not in ('none', 'own', 'all')
    or p_write not in ('none', 'own', 'all') then
    return jsonb_build_object('status', 'invalid', 'reason', 'invalid_input');
  end if;
  if (p_role = 'Staff' and registry.founder_only and (p_read <> 'none' or p_write <> 'none'))
    or (not registry.writable and (p_write <> 'none' or p_delete)) or (p_write = 'all' and p_read <> 'all')
    or (p_write = 'own' and p_read = 'none') then
    return jsonb_build_object('status', 'invalid', 'reason', 'permission_not_allowed');
  end if;
  insert into public.ascel_role_permissions (resource, role, read_scope, write_scope, can_delete, updated_at)
    values (p_resource, p_role, p_read, p_write, coalesce(p_delete, false), now())
    on conflict (resource, role) do update set read_scope = excluded.read_scope, write_scope = excluded.write_scope,
      can_delete = excluded.can_delete, updated_at = now();
  insert into public.ascel_audit (actor_id, action, subject_id, resource, data)
    values (member.id, 'permission.changed', member.id, 'permissions',
      jsonb_build_object('resource', p_resource, 'role', p_role, 'read', p_read, 'write', p_write, 'delete', p_delete));
  return jsonb_build_object('status', 'saved');
end;
$$;

create function public.ascel_audit_list(p_token_hash text, p_limit integer, p_before_at timestamptz, p_before_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_begin(p_token_hash);
begin
  if member.id is null then return null; end if;
  if member.role = 'Staff' then return jsonb_build_object('status', 'denied'); end if;
  return jsonb_build_object('status', 'ok', 'entries', (
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'when', e.created_at, 'actor', coalesce(m.display_name, 'system'),
      'action', e.action, 'resource', e.resource, 'subject', e.subject_id) order by e.created_at desc, e.id desc), '[]'::jsonb)
    from (select * from public.ascel_audit a
      where p_before_at is null or (a.created_at, a.id) < (p_before_at, p_before_id)
      order by a.created_at desc, a.id desc limit least(greatest(p_limit, 1), 201)) e
    left join public.ascel_members m on m.id = e.actor_id));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Public website RPCs (ascelstack.com). Published content only; no member data.
-- ---------------------------------------------------------------------------------------------
create function public.ascel_public_site()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(s.key, s.value) from public.ascel_settings s where s.public), '{}'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'title', p.title, 'summary', p.summary,
      'body', p.body, 'seo', p.seo, 'updatedAt', p.updated_at) order by p.slug)
      from public.ascel_site_pages p where p.published), '[]'::jsonb),
    'services', coalesce((select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'category', s.category,
      'billing', s.billing, 'summary', s.summary, 'deliverables', s.deliverables,
      'price', case when s.show_price then s.price_paise end, 'taxPercent', case when s.show_price then s.tax_bps / 100 end)
      order by s.sort, s.name) from public.ascel_services s where s.published and s.active), '[]'::jsonb));
$$;

create function public.ascel_public_posts(p_limit integer, p_before_at timestamptz, p_before_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'excerpt', p.excerpt,
    'coverUrl', p.cover_url, 'tags', p.tags, 'publishedAt', p.published_at) order by p.published_at desc, p.id desc), '[]'::jsonb)
  from (select * from public.ascel_site_posts x where x.published
    and (p_before_at is null or (x.published_at, x.id) < (p_before_at, p_before_id))
    order by x.published_at desc, x.id desc limit least(greatest(p_limit, 1), 51)) p;
$$;

create function public.ascel_public_post(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', p.slug, 'title', p.title, 'excerpt', p.excerpt, 'body', p.body, 'coverUrl', p.cover_url,
    'tags', p.tags, 'publishedAt', p.published_at, 'updatedAt', p.updated_at, 'author', m.display_name)
  from public.ascel_site_posts p left join public.ascel_members m on m.id = p.created_by
  where p.slug = p_slug and p.published;
$$;

-- Website enquiries become CRM leads. Repeated submissions from one email within ten minutes are absorbed.
create function public.ascel_public_enquiry(p_name text, p_email text, p_phone text, p_company text, p_service text,
  p_message text, p_page text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  lead_id uuid;
begin
  if exists (select 1 from public.ascel_leads where email = p_email and source = 'Website form'
    and created_at > now() - interval '10 minutes') then
    return 'accepted';
  end if;
  insert into public.ascel_leads (company, contact, email, phone, service, source, stage, notes, consent)
    values (coalesce(nullif(btrim(p_company), ''), p_name), p_name, p_email, nullif(p_phone, ''), nullif(p_service, ''),
      'Website form', 'New Lead', left(concat_ws(E'\n\n', nullif(p_message, ''), 'Submitted from ' || p_page), 4000), true)
    returning id into lead_id;
  insert into public.ascel_audit (action, subject_id, resource) values ('lead.website_enquiry', lead_id, 'leads');
  return 'accepted';
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Lock down: no direct table or view access for any API role. Only the RPCs below are callable,
-- and only by the Worker's service role.
-- ---------------------------------------------------------------------------------------------
do $$
declare
  relation text;
begin
  foreach relation in array array['ascel_customers', 'ascel_leads', 'ascel_services', 'ascel_quotations', 'ascel_agreements',
    'ascel_tasks', 'ascel_invoices', 'ascel_payments', 'ascel_expenses', 'ascel_announcements', 'ascel_campaigns',
    'ascel_approvals', 'ascel_approval_votes', 'ascel_settings', 'ascel_site_pages', 'ascel_site_posts', 'ascel_counters',
    'ascel_resources', 'ascel_role_permissions'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', relation);
  end loop;
  foreach relation in array array['ascel_v_leads', 'ascel_v_customers', 'ascel_v_services', 'ascel_v_quotations',
    'ascel_v_agreements', 'ascel_v_projects', 'ascel_v_tasks', 'ascel_v_invoices', 'ascel_v_payments', 'ascel_v_expenses',
    'ascel_v_announcements', 'ascel_v_campaigns', 'ascel_v_approvals', 'ascel_v_settings', 'ascel_v_site_pages',
    'ascel_v_site_posts'] loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', relation);
  end loop;
end;
$$;

revoke execute on function
  public.ascel_actor(), public.ascel_approving(), public.ascel_assign_number(), public.ascel_document_totals(),
  public.ascel_quotation_rules(), public.ascel_request_approval(text, text, uuid, text, text, bigint, integer),
  public.ascel_quotation_requests(), public.ascel_invoice_rules(), public.ascel_payment_rules(), public.ascel_expense_rules(),
  public.ascel_expense_requests(), public.ascel_published_at(), public.ascel_scope(text, text, text), public.ascel_begin(text),
  public.ascel_columns(text, jsonb), public.ascel_visible(text, uuid, uuid), public.ascel_record(text, uuid),
  public.ascel_records_list(text, text, integer, timestamptz, uuid, text), public.ascel_records_get(text, text, uuid),
  public.ascel_records_save(text, text, uuid, jsonb, integer), public.ascel_records_delete(text, text, uuid, integer),
  public.ascel_decide_approval(text, uuid, text, text), public.ascel_dashboard(text), public.ascel_members_list(text),
  public.ascel_member_save(text, uuid, text, text, text, text, integer, boolean, integer),
  public.ascel_authorize_handoff(uuid, text, text, text),
  public.ascel_permissions_get(text), public.ascel_permissions_set(text, text, text, text, text, boolean),
  public.ascel_audit_list(text, integer, timestamptz, uuid), public.ascel_public_site(),
  public.ascel_public_posts(integer, timestamptz, uuid), public.ascel_public_post(text),
  public.ascel_public_enquiry(text, text, text, text, text, text, text)
  from public, anon, authenticated, service_role;

grant execute on function
  public.ascel_records_list(text, text, integer, timestamptz, uuid, text), public.ascel_records_get(text, text, uuid),
  public.ascel_records_save(text, text, uuid, jsonb, integer), public.ascel_records_delete(text, text, uuid, integer),
  public.ascel_decide_approval(text, uuid, text, text), public.ascel_dashboard(text), public.ascel_members_list(text),
  public.ascel_member_save(text, uuid, text, text, text, text, integer, boolean, integer),
  public.ascel_authorize_handoff(uuid, text, text, text),
  public.ascel_permissions_get(text), public.ascel_permissions_set(text, text, text, text, text, boolean),
  public.ascel_audit_list(text, integer, timestamptz, uuid), public.ascel_public_site(),
  public.ascel_public_posts(integer, timestamptz, uuid), public.ascel_public_post(text),
  public.ascel_public_enquiry(text, text, text, text, text, text, text)
  to service_role;

commit;
