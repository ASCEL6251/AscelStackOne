import type { Hono } from 'hono';
import { z } from 'zod';
import type { Dependencies } from './dependencies';
import { body, idSchema, readCursor, writeCursor, type AppEnv, type C } from './http';
import { camelize, createSchema, isResource, toColumns, updateSchema } from './resources';

type Status = { status: string; reason?: string; record?: Record<string, unknown>; records?: Record<string, unknown>[] };
type Middleware = (c: C, next: () => Promise<void>) => Promise<Response | void>;

const pageSize = 100;
const reasons = new Set(['invalid_items', 'quotation_locked', 'invoice_locked', 'invoice_not_issued', 'expense_locked',
  'record_in_use', 'permission_not_allowed', 'invalid_input']);

/** Maps a database status to an HTTP response. Returns undefined when the status is a success. */
function failure(c: C, result: Status | null) {
  if (!result) return c.json({ error: 'sign_in_required' }, 401);
  switch (result.status) {
    case 'denied': return c.json({ error: 'permission_denied' }, 403);
    case 'missing': return c.json({ error: 'not_found' }, 404);
    case 'conflict': return c.json({ error: 'conflict' }, 409);
    case 'invalid': return c.json({ error: 'invalid_input', reason: reasons.has(result.reason ?? '') ? result.reason : 'invalid_input' }, 422);
    default: return undefined;
  }
}

const record = (row: Record<string, unknown> | undefined) => (row ? camelize(row) : row);

const memberSchema = z.strictObject({
  id: idSchema,
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  name: z.string().trim().min(1).max(100),
  title: z.string().trim().max(100).optional(),
  department: z.string().trim().max(60).optional(),
  discountLimit: z.number().min(0).max(100).optional(),
});
const memberUpdateSchema = z.strictObject({
  rev: z.number().int().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().max(100).optional(),
  department: z.string().trim().max(60).optional(),
  discountLimit: z.number().min(0).max(100).optional(),
  active: z.boolean().optional(),
});
const scope = z.enum(['none', 'own', 'all']);
const permissionSchema = z.strictObject({
  resource: z.string().regex(/^[a-z_]{1,40}$/),
  role: z.enum(['CTO', 'CFO', 'COO', 'CMO', 'Staff']),
  read: scope,
  write: scope,
  delete: z.boolean(),
});
const decisionSchema = z.strictObject({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(500).optional() });

export function registerWorkspace(app: Hono<AppEnv>, dependencies: Dependencies, authenticate: Middleware) {
  const rpc = (c: C) => dependencies.rpc(c.env);
  const token = (c: C) => ({ p_token_hash: c.get('tokenHash') });

  for (const path of ['/v1/r/*', '/v1/dashboard', '/v1/approvals/*', '/v1/members', '/v1/members/*', '/v1/permissions', '/v1/audit']) {
    app.use(path, authenticate);
  }

  app.get('/v1/r/:resource', async (c) => {
    const resource = c.req.param('resource');
    if (!isResource(resource)) return c.json({ error: 'not_found' }, 404);
    const query = c.req.query('cursor');
    const cursor = query ? readCursor(query) : undefined;
    if (query && !cursor) return c.json({ error: 'invalid_cursor' }, 400);
    const search = c.req.query('q')?.trim().slice(0, 100) || null;
    const result = await rpc(c)<Status | null>('ascel_records_list', {
      ...token(c), p_resource: resource, p_limit: pageSize + 1,
      p_before_at: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null, p_search: search,
    });
    const failed = failure(c, result);
    if (failed) return failed;
    const rows = result!.records ?? [];
    const nextCursor = rows.length > pageSize ? writeCursor(rows[pageSize - 1] as { created_at: string; id: string }) : null;
    return c.json({ records: rows.slice(0, pageSize).map(camelize), nextCursor });
  });

  app.get('/v1/r/:resource/:id', async (c) => {
    const resource = c.req.param('resource');
    const id = idSchema.safeParse(c.req.param('id'));
    if (!isResource(resource)) return c.json({ error: 'not_found' }, 404);
    if (!id.success) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_records_get', { ...token(c), p_resource: resource, p_id: id.data });
    return failure(c, result) ?? c.json({ record: record(result!.record) });
  });

  app.post('/v1/r/:resource', async (c) => {
    const resource = c.req.param('resource');
    if (!isResource(resource)) return c.json({ error: 'not_found' }, 404);
    const input = await body(c, createSchema(resource)) as Record<string, unknown> | undefined;
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const { id, ...fields } = input;
    const result = await rpc(c)<Status | null>('ascel_records_save', {
      ...token(c), p_resource: resource, p_id: id, p_data: toColumns(resource, fields), p_version: null,
    });
    return failure(c, result) ?? c.json({ record: record(result!.record) }, 201);
  });

  app.patch('/v1/r/:resource/:id', async (c) => {
    const resource = c.req.param('resource');
    const id = idSchema.safeParse(c.req.param('id'));
    if (!isResource(resource)) return c.json({ error: 'not_found' }, 404);
    const input = await body(c, updateSchema(resource)) as Record<string, unknown> | undefined;
    if (!id.success || !input) return c.json({ error: 'invalid_input' }, 400);
    const { rev, ...fields } = input;
    const result = await rpc(c)<Status | null>('ascel_records_save', {
      ...token(c), p_resource: resource, p_id: id.data, p_data: toColumns(resource, fields), p_version: rev,
    });
    return failure(c, result) ?? c.json({ record: record(result!.record) });
  });

  app.delete('/v1/r/:resource/:id', async (c) => {
    const resource = c.req.param('resource');
    const id = idSchema.safeParse(c.req.param('id'));
    const rev = z.coerce.number().int().min(1).safeParse(c.req.query('rev'));
    if (!isResource(resource)) return c.json({ error: 'not_found' }, 404);
    if (!id.success || !rev.success) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_records_delete', {
      ...token(c), p_resource: resource, p_id: id.data, p_version: rev.data,
    });
    return failure(c, result) ?? c.body(null, 204);
  });

  app.get('/v1/dashboard', async (c) => {
    const result = await rpc(c)<Record<string, unknown> | null>('ascel_dashboard', token(c));
    return result ? c.json(result) : c.json({ error: 'sign_in_required' }, 401);
  });

  app.post('/v1/approvals/:id/decision', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const input = await body(c, decisionSchema);
    if (!id.success || !input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_decide_approval', {
      ...token(c), p_id: id.data, p_decision: input.decision, p_note: input.note ?? null,
    });
    return failure(c, result) ?? c.json({ record: record(result!.record) });
  });

  app.get('/v1/members', async (c) => {
    const result = await rpc(c)<(Status & { members?: unknown[] }) | null>('ascel_members_list', token(c));
    return failure(c, result) ?? c.json({ members: result!.members });
  });

  app.post('/v1/members', async (c) => {
    const input = await body(c, memberSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_member_save', {
      ...token(c), p_id: input.id, p_email: input.email, p_name: input.name, p_title: input.title ?? null,
      p_department: input.department ?? null,
      p_discount_limit_bps: input.discountLimit === undefined ? null : Math.round(input.discountLimit * 100),
      p_active: true, p_version: null,
    });
    return failure(c, result) ?? c.json({ status: 'invited' }, 201);
  });

  app.patch('/v1/members/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const input = await body(c, memberUpdateSchema);
    if (!id.success || !input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_member_save', {
      ...token(c), p_id: id.data, p_email: null, p_name: input.name ?? null, p_title: input.title ?? null,
      p_department: input.department ?? null,
      p_discount_limit_bps: input.discountLimit === undefined ? null : Math.round(input.discountLimit * 100),
      p_active: input.active ?? null, p_version: input.rev,
    });
    return failure(c, result) ?? c.body(null, 204);
  });

  app.get('/v1/permissions', async (c) => {
    const result = await rpc(c)<(Status & { resources?: unknown; permissions?: unknown }) | null>('ascel_permissions_get', token(c));
    return failure(c, result) ?? c.json({ resources: result!.resources, permissions: result!.permissions });
  });

  app.put('/v1/permissions', async (c) => {
    const input = await body(c, permissionSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<Status | null>('ascel_permissions_set', {
      ...token(c), p_resource: input.resource, p_role: input.role, p_read: input.read, p_write: input.write, p_delete: input.delete,
    });
    return failure(c, result) ?? c.body(null, 204);
  });

  app.get('/v1/audit', async (c) => {
    const query = c.req.query('cursor');
    const cursor = query ? readCursor(query) : undefined;
    if (query && !cursor) return c.json({ error: 'invalid_cursor' }, 400);
    const result = await rpc(c)<(Status & { entries?: { id: string; when: string }[] }) | null>('ascel_audit_list', {
      ...token(c), p_limit: pageSize + 1, p_before_at: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null,
    });
    const failed = failure(c, result);
    if (failed) return failed;
    const entries = result!.entries ?? [];
    const last = entries[pageSize - 1];
    return c.json({
      entries: entries.slice(0, pageSize),
      nextCursor: entries.length > pageSize ? writeCursor({ created_at: last.when, id: last.id }) : null,
    });
  });
}
