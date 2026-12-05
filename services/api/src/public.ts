import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { siteOrigins } from './config';
import type { Dependencies } from './dependencies';
import { body, type AppEnv, type C } from './http';

/**
 * Read-only content and the enquiry form for the public website (ascelstack.com).
 * CORS is limited to the exact SITE_ORIGINS; published content is cacheable; enquiries require Turnstile.
 */
const enquirySchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  phone: z.string().trim().max(32).regex(/^[0-9+()\-\s]*$/).optional(),
  company: z.string().trim().max(160).optional(),
  service: z.string().trim().max(160).optional(),
  message: z.string().trim().max(3000).optional(),
  page: z.string().trim().max(200).regex(/^\/[A-Za-z0-9\-._~/]*$/).optional(),
  turnstileToken: z.string().min(1).max(2048),
  /** Honeypot: real visitors never fill this hidden field. */
  website: z.string().max(200).optional(),
});
const postCursorSchema = z.strictObject({ at: z.iso.datetime({ offset: true }), id: z.uuid() });

export function registerPublic(app: Hono<AppEnv>, dependencies: Dependencies) {
  const rpc = (c: C) => dependencies.rpc(c.env);

  app.use('/public/*', async (c, next) => {
    const origin = c.req.header('origin');
    const allowed = origin && siteOrigins(c.env).includes(origin) ? origin : undefined;
    if (c.req.method === 'OPTIONS') {
      if (!allowed) return c.body(null, 403);
      return c.body(null, 204, {
        'Access-Control-Allow-Origin': allowed,
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      });
    }
    // Browsers may post from the website only. Server-side rendering (no Origin header) may read content.
    if (origin && !allowed) return c.json({ error: 'origin_denied' }, 403);
    const address = c.req.header('CF-Connecting-IP') || 'local';
    const { success } = await c.env.PUBLIC_RATE_LIMIT.limit({ key: address + ':' + c.req.method + ':' + c.req.path.split('/')[3] });
    if (!success) {
      c.header('Retry-After', '60');
      return c.json({ error: 'rate_limited' }, 429);
    }
    await next();
    if (allowed) {
      c.header('Access-Control-Allow-Origin', allowed);
      c.header('Vary', 'Origin');
    }
    if (c.req.method === 'GET' && c.res.status === 200) {
      c.header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    }
  });
  app.use('/public/*', bodyLimit({ maxSize: 8192, onError: (c) => c.json({ error: 'payload_too_large' }, 413) }));

  app.get('/public/v1/site', async (c) => c.json(await rpc(c)('ascel_public_site', {})));

  app.get('/public/v1/posts', async (c) => {
    let cursor: z.infer<typeof postCursorSchema> | undefined;
    const query = c.req.query('cursor');
    if (query) {
      try {
        cursor = postCursorSchema.parse(JSON.parse(atob(query.slice(0, 256))));
      } catch {
        return c.json({ error: 'invalid_cursor' }, 400);
      }
    }
    const posts = await rpc(c)<{ id: string; publishedAt: string }[]>('ascel_public_posts', {
      p_limit: 21, p_before_at: cursor?.at ?? null, p_before_id: cursor?.id ?? null,
    });
    const last = posts[19];
    return c.json({
      posts: posts.slice(0, 20).map(({ id: _id, ...post }) => post),
      nextCursor: posts.length > 20 ? btoa(JSON.stringify({ at: last.publishedAt, id: last.id })) : null,
    });
  });

  app.get('/public/v1/posts/:slug', async (c) => {
    const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120).safeParse(c.req.param('slug'));
    if (!slug.success) return c.json({ error: 'not_found' }, 404);
    const post = await rpc(c)<unknown>('ascel_public_post', { p_slug: slug.data });
    return post ? c.json({ post }) : c.json({ error: 'not_found' }, 404);
  });

  app.post('/public/v1/enquiries', async (c) => {
    if (!c.req.header('origin')) return c.json({ error: 'origin_denied' }, 403);
    const input = await body(c, enquirySchema);
    if (!input) return c.json({ error: 'invalid_input' }, 400);
    // Bots that fill the honeypot get the same response as people, so the trap is not revealed.
    if (input.website) return c.json({ status: 'received' }, 202);
    const human = await dependencies.verifyHuman(c.env, input.turnstileToken, c.req.header('CF-Connecting-IP'));
    if (!human) return c.json({ error: 'verification_failed' }, 403);
    await rpc(c)('ascel_public_enquiry', {
      p_name: input.name, p_email: input.email, p_phone: input.phone ?? '', p_company: input.company ?? '',
      p_service: input.service ?? '', p_message: input.message ?? '', p_page: input.page ?? '/',
    });
    return c.json({ status: 'received' }, 202);
  });
}
