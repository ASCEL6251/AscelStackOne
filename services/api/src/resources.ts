import { z } from 'zod';

/**
 * Panel resources. Each field maps an API name (camelCase, as returned by the read views) to its database
 * column, with strict validation. Unknown fields are rejected; system columns are never writable.
 */
type Field = { column: string; schema: z.ZodType; toDb?: (value: never) => unknown };

const text = (max: number) => z.string().trim().max(max);
const name = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).nullable().transform((value) => value || null);
const paise = z.number().int().min(0).max(1_000_000_000_000);
const date = z.iso.date().nullable();
const id = z.uuid().nullable();
const percent = z.number().min(0).max(100);
const bps = (value: number) => Math.round(value * 100);
const email = z.string().trim().toLowerCase().max(254).pipe(z.union([z.literal(''), z.email()]))
  .transform((value) => value || null).nullable();
const tags = (count: number, max: number) => z.array(name(max)).max(count);
const priority = z.enum(['Urgent', 'High', 'Medium', 'Low']);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80);
const taxPercent = z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]);

const items = z.array(z.strictObject({
  serviceId: z.uuid().optional(),
  name: name(160),
  description: text(500).optional(),
  qty: z.number().int().min(1).max(100_000),
  unit: paise,
  tax: taxPercent,
})).max(100);

const field = (column: string, schema: z.ZodType, toDb?: Field['toDb']): Field => ({ column, schema, toDb });

const pageBlock = z.strictObject({
  type: z.enum(['hero', 'text', 'features', 'services', 'testimonials', 'faq', 'cta', 'image', 'stats', 'contact']),
  data: z.record(z.string().max(60), z.unknown()),
}).refine((block) => JSON.stringify(block).length <= 20_000);

export const resources = {
  leads: {
    required: ['company'],
    fields: {
      company: field('company', name(160)),
      contact: field('contact', optional(120)),
      phone: field('phone', optional(32)),
      email: field('email', email),
      city: field('city', optional(80)),
      source: field('source', name(40)),
      service: field('service', optional(160)),
      value: field('value_paise', paise),
      score: field('score', z.number().int().min(0).max(100)),
      stage: field('stage', z.enum(['New Lead', 'Contacted', 'Interested', 'Meeting Scheduled', 'Quotation Sent', 'Negotiation',
        'Agreement Signed', 'Payment Received', 'Converted', 'Lost'])),
      ownerId: field('owner_id', id),
      nextFollowUp: field('next_follow_up', date),
      lostReason: field('lost_reason', optional(200)),
      notes: field('notes', optional(4000)),
      customerId: field('customer_id', id),
    },
  },
  customers: {
    required: ['name'],
    fields: {
      name: field('name', name(160)),
      contact: field('contact', optional(120)),
      email: field('email', email),
      phone: field('phone', optional(32)),
      gstin: field('gstin', z.string().trim().toUpperCase().pipe(z.union([z.literal(''), z.string().regex(/^[0-9]{2}[A-Z0-9]{13}$/)]))
        .transform((value) => value || null).nullable()),
      stateCode: field('state_code', z.string().regex(/^[0-9]{2}$/).nullable()),
      city: field('city', optional(80)),
      address: field('address', optional(500)),
      services: field('services', tags(20, 80)),
      status: field('status', z.enum(['Active', 'Onboarding', 'Inactive'])),
      ownerId: field('owner_id', id),
    },
  },
  services: {
    required: ['slug', 'name', 'price'],
    fields: {
      slug: field('slug', slug),
      name: field('name', name(160)),
      category: field('category', name(80)),
      billing: field('billing', z.enum(['One-time', 'Monthly', 'Annual'])),
      price: field('price_paise', paise),
      minPrice: field('min_price_paise', paise),
      tax: field('tax_bps', taxPercent, (value: number) => value * 100),
      version: field('version_label', name(20)),
      active: field('active', z.boolean()),
      published: field('published', z.boolean()),
      showPrice: field('show_price', z.boolean()),
      summary: field('summary', optional(1000)),
      deliverables: field('deliverables', tags(30, 160)),
      sort: field('sort', z.number().int().min(-1000).max(1000)),
    },
  },
  quotations: {
    required: ['customerId'],
    fields: {
      customerId: field('customer_id', z.uuid()),
      leadId: field('lead_id', id),
      ownerId: field('owner_id', id),
      status: field('status', z.enum(['Draft', 'Pending Approval', 'Approved', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Converted'])),
      issued: field('issued_on', date),
      validUntil: field('valid_until', date),
      discount: field('discount_bps', percent, bps),
      items: field('items', items),
      notes: field('notes', optional(4000)),
      version: field('revision', z.number().int().min(1).max(999)),
    },
  },
  agreements: {
    required: ['customerId', 'template'],
    fields: {
      customerId: field('customer_id', z.uuid()),
      quotationId: field('quotation_id', id),
      template: field('template', name(120)),
      templateVersion: field('template_version', name(20)),
      value: field('value_paise', paise),
      status: field('status', z.enum(['Draft', 'Pending Signatory', 'Sent', 'Signed', 'Executed', 'Cancelled'])),
      body: field('body', optional(100_000)),
      ownerId: field('owner_id', id),
      signedOn: field('signed_on', date),
    },
  },
  projects: {
    required: ['name', 'department'],
    fields: {
      name: field('name', name(120)),
      department: field('team', name(80)),
      customerId: field('customer_id', id),
      leadId: field('lead_id', id),
      progress: field('progress', z.number().int().min(0).max(100)),
      status: field('status', z.enum(['Planning', 'In progress', 'At risk', 'Review', 'Delivered'])),
      due: field('due_date', date),
      budget: field('budget_paise', paise),
      cost: field('cost_paise', paise),
      priority: field('priority', priority),
    },
  },
  tasks: {
    required: ['title'],
    fields: {
      title: field('title', name(200)),
      projectId: field('project_id', id),
      assigneeId: field('assignee_id', id),
      status: field('status', z.enum(['Backlog', 'To do', 'In progress', 'In review', 'Done'])),
      priority: field('priority', priority),
      due: field('due_on', date),
      label: field('label', optional(40)),
      estimate: field('estimate_hours', z.number().int().min(0).max(1000)),
      blockedById: field('blocked_by', id),
    },
  },
  invoices: {
    required: ['customerId'],
    fields: {
      customerId: field('customer_id', z.uuid()),
      quotationId: field('quotation_id', id),
      status: field('status', z.enum(['Draft', 'Issued', 'Cancelled'])),
      issued: field('issued_on', date),
      due: field('due_on', date),
      discount: field('discount_bps', percent, bps),
      items: field('items', items),
      notes: field('notes', optional(4000)),
      method: field('method', optional(60)),
    },
  },
  payments: {
    required: ['invoiceId', 'amount'],
    fields: {
      invoiceId: field('invoice_id', z.uuid()),
      amount: field('amount_paise', paise.min(1)),
      receivedOn: field('received_on', z.iso.date()),
      method: field('method', name(60)),
      reference: field('reference', optional(120)),
    },
  },
  expenses: {
    required: ['category', 'vendor', 'amount'],
    fields: {
      date: field('spent_on', z.iso.date()),
      category: field('category', name(60)),
      vendor: field('vendor', name(120)),
      amount: field('amount_paise', paise.min(1)),
      recurring: field('recurring', z.boolean()),
      status: field('status', z.enum(['Pending', 'Approved', 'Rejected'])),
      notes: field('notes', optional(2000)),
    },
  },
  announcements: {
    required: ['title'],
    fields: {
      title: field('title', name(160)),
      body: field('body', text(4000)),
      audience: field('audience', name(60)),
      pinned: field('pinned', z.boolean()),
    },
  },
  campaigns: {
    required: ['name', 'channel'],
    fields: {
      name: field('name', name(120)),
      channel: field('channel', name(40)),
      status: field('status', z.enum(['Draft', 'Scheduled', 'Active', 'Paused', 'Ended'])),
      budget: field('budget_paise', paise),
      spend: field('spend_paise', paise),
      leads: field('leads', z.number().int().min(0).max(1_000_000)),
      conv: field('conversions', z.number().int().min(0).max(1_000_000)),
      startsOn: field('starts_on', date),
      endsOn: field('ends_on', date),
    },
  },
  approvals: { required: [], fields: {} },
  settings: {
    required: ['key', 'value'],
    fields: {
      key: field('key', z.string().regex(/^[a-z][a-z0-9_.-]{1,63}$/)),
      value: field('value', z.record(z.string().max(60), z.unknown()).refine((value) => JSON.stringify(value).length <= 60_000)),
      public: field('public', z.boolean()),
    },
  },
  site_pages: {
    required: ['slug', 'title'],
    fields: {
      slug: field('slug', z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/).max(120)),
      title: field('title', name(160)),
      summary: field('summary', optional(500)),
      body: field('body', z.array(pageBlock).max(100)),
      seo: field('seo', z.strictObject({ title: text(70).optional(), description: text(170).optional(),
        image: z.url({ protocol: /^https$/ }).max(500).optional() })),
      published: field('published', z.boolean()),
    },
  },
  site_posts: {
    required: ['slug', 'title'],
    fields: {
      slug: field('slug', z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120)),
      title: field('title', name(200)),
      excerpt: field('excerpt', optional(500)),
      body: field('body', text(100_000)),
      coverUrl: field('cover_url', z.url({ protocol: /^https$/ }).max(500).nullable()),
      tags: field('tags', tags(12, 40)),
      published: field('published', z.boolean()),
    },
  },
} satisfies Record<string, { required: string[]; fields: Record<string, Field> }>;

export type ResourceName = keyof typeof resources;
export const resourceNames = Object.keys(resources) as ResourceName[];
export const isResource = (value: string): value is ResourceName => Object.hasOwn(resources, value);

function shape(resource: ResourceName, mode: 'create' | 'update') {
  const { fields, required } = resources[resource] as { fields: Record<string, Field>; required: string[] };
  return Object.fromEntries(Object.entries(fields).map(([key, { schema }]) =>
    [key, mode === 'create' && required.includes(key) ? schema : schema.optional()]));
}

const schemas = new Map<string, z.ZodType>();
export function createSchema(resource: ResourceName) {
  const key = 'create:' + resource;
  if (!schemas.has(key)) schemas.set(key, z.strictObject({ id: z.uuid(), ...shape(resource, 'create') }));
  return schemas.get(key)!;
}
export function updateSchema(resource: ResourceName) {
  const key = 'update:' + resource;
  if (!schemas.has(key)) schemas.set(key, z.strictObject({ rev: z.number().int().min(1), ...shape(resource, 'update') }));
  return schemas.get(key)!;
}

/** Converts validated API fields into database columns. */
export function toColumns(resource: ResourceName, input: Record<string, unknown>) {
  const { fields } = resources[resource] as { fields: Record<string, Field> };
  const columns: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const definition = fields[key];
    if (!definition || value === undefined) continue;
    columns[definition.column] = definition.toDb && value !== null ? definition.toDb(value as never) : value;
  }
  return columns;
}

/** Converts a read-view row (snake_case keys) into the API shape. Nested JSON is left as stored. */
export function camelize(row: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
}
