import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { browserPage, browserScript } from './browser';
import { configuredOrigin, founderRole, type Env } from './config';
import { productionDependencies, type Dependencies } from './dependencies';
import { bearer, body, digest, idSchema, keySchema, randomKey, readCursor, type AppEnv, type C, type Cursor } from './http';
import { registerPublic } from './public';
import { registerWorkspace } from './workspace';

const startSchema = z.strictObject({
  verifierHash: keySchema,
  deviceKey: keySchema,
  label: z.string().trim().min(1).max(80),
  platform: z.enum(['macos', 'windows']),
});
const authorizeSchema = z.strictObject({ challengeId: idSchema });
const exchangeSchema = authorizeSchema.extend({ verifier: keySchema });
const projectSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1).max(120),
  team: z.string().trim().min(1).max(80),
  dueDate: z.iso.date().nullable(),
});
type Project = Cursor & { name: string; team: string; status: string; due_date: string | null };

export function createApp(dependencies = productionDependencies) {
  const app = new Hono<AppEnv>();
  const rpc = (c: C): ReturnType<Dependencies['rpc']> => dependencies.rpc(c.env);
  const tokenArgs = (c: C) => ({ p_token_hash: c.get('tokenHash') });

  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Cross-Origin-Resource-Policy', 'same-site');
    if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
    await next();
    if (!c.res.headers.has('Content-Security-Policy')) {
      c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    }
  });
  app.onError((_error, c) => c.json({ error: 'service_unavailable' }, 503));
  app.get('/health', (c) => c.json({ status: 'ok' }));

  app.get('/desktop/authorize', (c) => {
    const origin = configuredOrigin(c.env.BROWSER_AUTH_ORIGIN, true);
    if (new URL(c.req.url).origin !== origin) return c.text('Open the configured sign-in address from your desktop app.', 400);
    const id = idSchema.safeParse(c.req.query('challenge'));
    if (!id.success) return c.text('Start a sign-in request from your desktop app.', 400);
    const issuer = configuredOrigin(c.env.CLERK_ISSUER);
    c.header('Content-Security-Policy', [
      "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
      `script-src 'self' ${issuer} https://challenges.cloudflare.com https://*.protect.clerk.com`, "style-src 'unsafe-inline'",
      `connect-src 'self' ${issuer} https://clerk-telemetry.com https://*.clerk-telemetry.com https://challenges.cloudflare.com https://*.protect.clerk.com:*`,
      `img-src 'self' data: ${issuer} https://img.clerk.com`,
      `frame-src ${issuer} https://challenges.cloudflare.com https://*.protect.clerk.com`, "worker-src 'self' blob:",
    ].join('; '));
    return c.html(browserPage(c.env, id.data));
  });
  app.get('/desktop/authorize.js', (c) => c.body(browserScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' }));

  const tooLarge = (c: C) => c.json({ error: 'payload_too_large' }, 413);
  const smallBody = bodyLimit({ maxSize: 8192, onError: tooLarge });
  const recordBody = bodyLimit({ maxSize: 256 * 1024, onError: tooLarge });
  app.use('/v1/*', (c, next) => (c.req.path.startsWith('/v1/r/') ? recordBody : smallBody)(c, next));
  app.use('/v1/desktop/*', async (c, next) => {
    const address = c.req.header('CF-Connecting-IP') || 'local';
    const { success } = await c.env.DESKTOP_RATE_LIMIT.limit({ key: address + ':' + c.req.path });
    if (!success) {
      c.header('Retry-After', '60');
      return c.json({ error: 'rate_limited' }, 429);
    }
    await next();
  });
  app.post('/v1/desktop/challenges', async (c) => {
    const input = await body(c, startSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const origin = configuredOrigin(c.env.BROWSER_AUTH_ORIGIN, true);
    const challengeId = await rpc(c)<string>('ascel_start_handoff', {
      p_verifier_hash: input.verifierHash,
      p_device_key_hash: await digest(input.deviceKey),
      p_label: input.label,
      p_platform: input.platform,
    });
    const browserUrl = new URL('/desktop/authorize', origin);
    browserUrl.searchParams.set('challenge', challengeId);
    return c.json({ challengeId, browserUrl: browserUrl.href }, 201);
  });
  app.post('/v1/desktop/authorize', async (c) => {
    const origin = configuredOrigin(c.env.BROWSER_AUTH_ORIGIN, true);
    if (c.req.header('origin') !== origin) return c.json({ error: 'origin_denied' }, 403);
    const input = await body(c, authorizeSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const token = bearer(c);
    if (!token || token.length > 8192) return c.json({ error: 'sign_in_required' }, 401);
    const identity = await dependencies.authenticate(c.env, token);
    if (!identity) return c.json({ error: 'sign_in_required' }, 401);
    const status = await rpc(c)<string>('ascel_authorize_handoff', {
      p_id: input.challengeId,
      p_clerk_user_id: identity.id,
      p_email: identity.email,
      p_founder_role: founderRole(c.env, identity.email),
    });
    if (status === 'expired') return c.json({ error: status }, 410);
    if (status === 'already_authorized') return c.json({ error: status }, 409);
    if (status !== 'authorized') return c.json({ error: 'membership_denied' }, 403);
    return c.json({ status });
  });
  app.post('/v1/desktop/exchange', async (c) => {
    const input = await body(c, exchangeSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const token = randomKey();
    const status = await rpc(c)<string>('ascel_exchange_handoff', {
      p_id: input.challengeId,
      p_verifier_hash: await digest(input.verifier),
      p_token_hash: await digest(token),
    });
    if (status === 'waiting' || status === 'approval_required') return c.json({ status }, 202);
    if (status === 'expired') return c.json({ error: status }, 410);
    if (status !== 'ready') return c.json({ error: 'device_denied' }, 403);
    return c.json({ status, token });
  });

  const authenticateDevice = async (c: C, next: () => Promise<void>) => {
    const token = keySchema.safeParse(bearer(c));
    if (!token.success) return c.json({ error: 'sign_in_required' }, 401);
    const tokenHash = await digest(token.data);
    const { success } = await c.env.API_RATE_LIMIT.limit({ key: tokenHash });
    if (!success) {
      c.header('Retry-After', '60');
      return c.json({ error: 'rate_limited' }, 429);
    }
    c.set('tokenHash', tokenHash);
    await next();
  };
  registerPublic(app, dependencies);
  registerWorkspace(app, dependencies, authenticateDevice);
  app.use('/v1/session', authenticateDevice);
  app.use('/v1/projects', authenticateDevice);
  app.use('/v1/projects/*', authenticateDevice);
  app.use('/v1/devices', authenticateDevice);
  app.use('/v1/devices/*', authenticateDevice);

  app.get('/v1/session', async (c) => {
    const member = await rpc(c)('ascel_current_member', tokenArgs(c));
    return member ? c.json({ member }) : c.json({ error: 'sign_in_required' }, 401);
  });
  app.delete('/v1/session', async (c) => {
    await rpc(c)('ascel_end_session', tokenArgs(c));
    return c.body(null, 204);
  });
  app.get('/v1/projects', async (c) => {
    const query = c.req.query('cursor');
    const cursor = query ? readCursor(query) : undefined;
    if (query && !cursor) return c.json({ error: 'invalid_cursor' }, 400);
    const projects = await rpc(c)<Project[] | null>('ascel_list_projects', {
      ...tokenArgs(c), p_limit: 51, p_before_at: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null,
    });
    if (!projects) return c.json({ error: 'sign_in_required' }, 401);
    const { id, created_at } = projects[49] ?? {};
    const nextCursor = projects.length > 50 ? btoa(JSON.stringify({ id, created_at })) : null;
    return c.json({ projects: projects.slice(0, 50), nextCursor });
  });
  app.post('/v1/projects', async (c) => {
    const input = await body(c, projectSchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<{ status: string; project?: Project } | null>('ascel_create_project', {
      ...tokenArgs(c), p_id: input.id, p_name: input.name, p_team: input.team, p_due_date: input.dueDate,
    });
    if (!result) return c.json({ error: 'sign_in_required' }, 401);
    if (result.status === 'denied') return c.json({ error: 'permission_denied' }, 403);
    if (result.status === 'conflict') return c.json({ error: 'project_conflict' }, 409);
    return c.json({ project: result.project }, 201);
  });
  app.get('/v1/projects/:id/assignments', async (c) => {
    const projectId = idSchema.safeParse(c.req.param('id'));
    if (!projectId.success) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<{ status: string; assignments?: unknown[] } | null>('ascel_project_assignments_get', {
      ...tokenArgs(c), p_project_id: projectId.data,
    });
    if (!result) return c.json({ error: 'sign_in_required' }, 401);
    if (result.status === 'denied') return c.json({ error: 'permission_denied' }, 403);
    if (result.status === 'missing') return c.json({ error: 'unknown_project' }, 404);
    return c.json({ assignments: result.assignments });
  });
  app.post('/v1/projects/:id/assignments', async (c) => {
    const projectId = idSchema.safeParse(c.req.param('id'));
    const input = await body(c, z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) }));
    if (!projectId.success || !input) return c.json({ error: 'invalid_input' }, 400);
    const result = await rpc(c)<{ status: string; assignment?: unknown } | null>('ascel_project_assignments_add', {
      ...tokenArgs(c), p_project_id: projectId.data, p_email: input.email,
    });
    if (!result) return c.json({ error: 'sign_in_required' }, 401);
    if (result.status === 'denied') return c.json({ error: 'permission_denied' }, 403);
    if (result.status === 'missing_staff') return c.json({ error: 'unknown_staff' }, 422);
    if (result.status === 'missing') return c.json({ error: 'unknown_project' }, 404);
    return c.json({ assignment: result.assignment }, 201);
  });
  app.delete('/v1/projects/:id/assignments/:memberId', async (c) => {
    const projectId = idSchema.safeParse(c.req.param('id'));
    const memberId = idSchema.safeParse(c.req.param('memberId'));
    if (!projectId.success || !memberId.success) return c.json({ error: 'invalid_input' }, 400);
    const status = await rpc(c)<string>('ascel_project_assignments_remove', {
      ...tokenArgs(c), p_project_id: projectId.data, p_member_id: memberId.data,
    });
    if (status === 'unauthorized') return c.json({ error: 'sign_in_required' }, 401);
    if (status === 'denied') return c.json({ error: 'permission_denied' }, 403);
    return c.body(null, 204);
  });
  app.get('/v1/devices', async (c) => {
    const result = await rpc(c)<{ status: string; devices?: unknown[] } | null>('ascel_list_devices', tokenArgs(c));
    if (!result) return c.json({ error: 'sign_in_required' }, 401);
    if (result.status !== 'ok') return c.json({ error: 'permission_denied' }, 403);
    return c.json({ devices: result.devices });
  });
  app.patch('/v1/devices/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const input = await body(c, z.strictObject({ status: z.enum(['approved', 'revoked']) }));
    if (!id.success || !input) return c.json({ error: 'invalid_input' }, 400);
    const status = await rpc(c)<string>('ascel_set_device_status', {
      ...tokenArgs(c), p_device_id: id.data, p_status: input.status,
    });
    if (status === 'unauthorized') return c.json({ error: 'sign_in_required' }, 401);
    if (status === 'denied') return c.json({ error: 'permission_denied' }, 403);
    if (status === 'missing') return c.json({ error: 'unknown_device' }, 404);
    if (status === 'conflict') return c.json({ error: 'revoked_device' }, 409);
    return c.body(null, 204);
  });

  return app;
}

export default {
  fetch: createApp().fetch,
  async scheduled(_event: unknown, env: Env) {
    await productionDependencies.rpc(env)('ascel_prune_expired', {});
  },
};
