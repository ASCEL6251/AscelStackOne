import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../src/index';
import type { Env } from '../src/config';
import type { Identity, Rpc } from '../src/dependencies';

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const key = () => randomBytes(32).toString('hex');
const allow = { async limit() { return { success: true }; } };

export const migrations = ['202612050001_desktop_foundation.sql', '202612060001_workspace_platform.sql'];

/** A local PostgreSQL with the real migrations, the Worker app, and fixture identities. */
export async function harness(identities: Record<string, Identity>, founderEmails: Record<string, string> = {}) {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for (const file of migrations) {
    await db.exec(await readFile(new URL('../../../supabase/migrations/' + file, import.meta.url), 'utf8'));
  }
  const env: Env = {
    BROWSER_AUTH_ORIGIN: 'https://login.example.test',
    CLERK_ISSUER: 'https://clerk.example.test',
    CLERK_PUBLISHABLE_KEY: 'pk_test_example',
    CLERK_SECRET_KEY: 'used-only-with-fake-identity',
    SUPABASE_URL: 'https://db.example.test',
    SUPABASE_SERVICE_ROLE_KEY: 'used-only-with-local-postgres',
    SITE_ORIGINS: 'https://site.example.test',
    TURNSTILE_SECRET_KEY: 'test-secret',
    DESKTOP_RATE_LIMIT: allow,
    API_RATE_LIMIT: allow,
    PUBLIC_RATE_LIMIT: allow,
    ...Object.fromEntries(Object.entries(founderEmails).map(([role, email]) => [`FOUNDER_${role}_EMAIL`, email])),
  };
  const rpc: Rpc = async <T>(name: string, parameters: Record<string, unknown>) => db.transaction(async (transaction) => {
    await transaction.exec('set local role service_role');
    const args = Object.keys(parameters).map((parameter, index) => `${parameter} => $${index + 1}`).join(', ');
    const values = Object.values(parameters).map((value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : value));
    const result = await transaction.query<{ value: T }>(`select public.${name}(${args}) as value`, values);
    return result.rows[0].value;
  });
  const app = createApp({
    rpc: () => rpc,
    authenticate: async (_, token) => identities[token] ?? null,
    verifyHuman: async (_, token) => token === 'human',
  });

  type Options = { method?: string; data?: unknown; token?: string; origin?: string };
  async function request(path: string, want: number, options: Options = {}) {
    const response = await app.request(env.BROWSER_AUTH_ORIGIN + path, {
      method: options.method,
      headers: {
        ...(options.data === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
        ...(options.origin ? { Origin: options.origin } : {}),
      },
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    }, env);
    const text = await response.text();
    assert.equal(response.status, want, `${options.method ?? 'GET'} ${path} responded ${response.status}: ${text}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { payload: (text ? JSON.parse(text) : null) as any, headers: response.headers };
  }

  /** Enrolls a device for an identity and returns its session token. The device is approved in the database. */
  async function signIn(identity: string) {
    const verifier = key();
    const { payload: { challengeId } } = await request('/v1/desktop/challenges', 201, {
      method: 'POST', data: { verifierHash: hash(verifier), deviceKey: key(), platform: 'macos', label: 'Laptop ' + identity },
    });
    await request('/v1/desktop/authorize', 200, { method: 'POST', origin: env.BROWSER_AUTH_ORIGIN, token: identity, data: { challengeId } });
    await db.exec("update ascel_devices set status = 'approved' where status = 'pending'");
    const { payload } = await request('/v1/desktop/exchange', 200, { method: 'POST', data: { challengeId, verifier } });
    return payload.token as string;
  }

  return { db, env, request, signIn };
}
