import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../src/index';
import type { Env } from '../src/config';
import type { Rpc } from '../src/dependencies';
import { migrations } from './harness';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const key = () => randomBytes(32).toString('hex');

test('desktop enrollment, role-scoped projects, and revocation through the real migration', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for (const file of migrations) {
    await db.exec(await readFile(new URL('../../../supabase/migrations/' + file, import.meta.url), 'utf8'));
  }
  const identities = {
    founder: { id: 'user_founder', email: 'founder@example.test' },
    staff: { id: 'user_staff', email: 'staff@example.test' },
    guest: { id: 'user_guest', email: 'guest@example.test' },
  };
  const staffId = randomUUID();
  await db.query(
    'insert into ascel_members(id, clerk_user_id, email, display_name, role) values ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)',
    [randomUUID(), identities.founder.id, identities.founder.email, 'Test Founder', 'CEO', staffId, identities.staff.id, identities.staff.email, 'Test Staff', 'Staff'],
  );

  const env: Env = {
    BROWSER_AUTH_ORIGIN: 'https://login.example.test',
    CLERK_ISSUER: 'https://clerk.example.test',
    CLERK_PUBLISHABLE_KEY: 'pk_test_example',
    CLERK_SECRET_KEY: 'used-only-with-fake-identity',
    SUPABASE_URL: 'https://db.example.test',
    SUPABASE_SERVICE_ROLE_KEY: 'used-only-with-local-postgres',
    FOUNDER_CEO_EMAIL: identities.founder.email,
    DESKTOP_RATE_LIMIT: { async limit() { return { success: true }; } },
    API_RATE_LIMIT: { async limit() { return { success: true }; } },
    PUBLIC_RATE_LIMIT: { async limit() { return { success: true }; } },
  };
  const rpc: Rpc = async <T>(name: string, parameters: Record<string, unknown>) => db.transaction(async (transaction) => {
    await transaction.exec('set local role service_role');
    const args = Object.keys(parameters).map((parameter, index) => `${parameter} => $${index + 1}`).join(', ');
    const result = await transaction.query<{ value: T }>(`select public.${name}(${args}) as value`, Object.values(parameters));
    return result.rows[0].value;
  });

  const app = createApp({
    rpc: () => rpc,
    authenticate: async (_, token) => identities[token as keyof typeof identities] ?? null,
    verifyHuman: async () => false,
  });

  async function request(path: string, want: number, options: { method?: string; data?: unknown; token?: string; origin?: string } = {}) {
    const response = await app.request(env.BROWSER_AUTH_ORIGIN + path, {
      method: options.method,
      headers: {
        ...(options.data === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
        ...(options.origin ? { Origin: options.origin } : {}),
      },
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    }, env);
    const payload = want === 204 ? null : await response.json();
    assert.equal(response.status, want, `${path} responded ${response.status}: ${JSON.stringify(payload)}`);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return payload;
  }

  async function start(identity: keyof typeof identities, deviceKey = key(), expectedAuthorization = 200) {
    const verifier = key();
    const { challengeId, browserUrl } = await request('/v1/desktop/challenges', 201, {
      method: 'POST', data: { verifierHash: hash(verifier), deviceKey, platform: 'macos', label: 'Test laptop' },
    });
    assert.equal(new URL(browserUrl).searchParams.get('challenge'), challengeId);
    await request('/v1/desktop/authorize', expectedAuthorization, {
      method: 'POST', origin: env.BROWSER_AUTH_ORIGIN, token: identity, data: { challengeId },
    });
    return { challengeId, verifier };
  }
  const exchange = (data: { challengeId: string; verifier: string }, status: number) =>
    request('/v1/desktop/exchange', status, { method: 'POST', data });

  await request('/v1/projects', 401);
  await start('guest', key(), 403);
  const founderHandoff = await start('founder');
  assert.equal((await exchange(founderHandoff, 202)).status, 'approval_required');

  // A trusted operator reviews and enrolls the first founder's device.
  await db.exec("update ascel_devices set status = 'approved'");
  const { token: founder } = await exchange(founderHandoff, 200);
  await exchange(founderHandoff, 410);
  assert.equal((await request('/v1/session', 200, { token: founder })).member.role, 'CEO');

  const first = { id: randomUUID(), name: 'Project Indigo', team: 'Design', dueDate: '2026-12-11' };
  const second = { ...first, id: randomUUID(), name: 'Project Emerald', dueDate: null };
  for (const data of [first, first, second]) {
    await request('/v1/projects', 201, { method: 'POST', token: founder, data });
  }
  await request('/v1/projects', 409, { method: 'POST', token: founder, data: { ...first, name: 'Different project' } });
  assert.equal((await request('/v1/projects', 200, { token: founder })).projects.length, 2);

  const staffKey = key();
  const staffHandoff = await start('staff', staffKey);
  assert.equal((await exchange(staffHandoff, 202)).status, 'approval_required');
  const devices = (await request('/v1/devices', 200, { token: founder })).devices;
  const pending = devices.find(({ status }: { status: string }) => status === 'pending');
  assert.equal(pending.member, 'Test Staff');
  assert.equal('key_hash' in pending, false);
  await request('/v1/devices/' + pending.id, 204, { method: 'PATCH', token: founder, data: { status: 'approved' } });

  const { token: staff } = await exchange(staffHandoff, 200);
  assert.deepEqual((await request('/v1/projects', 200, { token: staff })).projects, []);
  const assignmentPath = '/v1/projects/' + first.id + '/assignments';
  await request(assignmentPath, 403, { token: staff });
  await request(assignmentPath, 403, { method: 'POST', token: staff, data: { email: identities.staff.email } });
  await request(assignmentPath, 422, { method: 'POST', token: founder, data: { email: identities.guest.email } });
  for (const email of [' STAFF@EXAMPLE.TEST ', identities.staff.email]) {
    const result = await request(assignmentPath, 201, { method: 'POST', token: founder, data: { email } });
    assert.equal(result.assignment.id, staffId);
  }
  assert.equal((await request(assignmentPath, 200, { token: founder })).assignments.length, 1);
  const visible = (await request('/v1/projects', 200, { token: staff })).projects;
  assert.deepEqual(visible.map(({ id }: { id: string }) => id), [first.id]);
  await request('/v1/projects', 403, { method: 'POST', token: staff, data: second });
  await request('/v1/devices', 403, { token: staff });
  await request(assignmentPath + '/' + staffId, 204, { method: 'DELETE', token: founder });
  assert.deepEqual((await request('/v1/projects', 200, { token: staff })).projects, []);

  const approvedHandoff = await start('staff', staffKey);
  const { token: anotherSession } = await exchange(approvedHandoff, 200);
  await request('/v1/session', 204, { method: 'DELETE', token: anotherSession });
  await request('/v1/session', 401, { token: anotherSession });
  await request('/v1/devices/' + pending.id, 204, { method: 'PATCH', token: founder, data: { status: 'revoked' } });
  await request('/v1/session', 401, { token: staff });
  await start('staff', staffKey, 403);
  await request('/v1/devices/' + pending.id, 409, { method: 'PATCH', token: founder, data: { status: 'approved' } });

  await db.query(
    `insert into ascel_projects (name, team, created_by, created_at)
     select 'Fixture ' || entry, 'QA', (select id from ascel_members where role = 'CEO'), timestamptz '2026-12-05 00:00:00Z'
     from generate_series(1, 51) entry`,
  );
  const firstPage = await request('/v1/projects', 200, { token: founder });
  const nextPage = await request('/v1/projects?cursor=' + encodeURIComponent(firstPage.nextCursor), 200, { token: founder });
  assert.equal(firstPage.projects.length, 50);
  assert.equal(nextPage.projects.length, 3);
  assert.equal(nextPage.nextCursor, null);
  assert.equal(new Set([...firstPage.projects, ...nextPage.projects].map((project) => project.id)).size, 53);

  await db.exec("update ascel_members set active = false where role = 'CEO'");
  await request('/v1/projects', 401, { token: founder });

  const audit = await db.query<{ count: number }>("select count(*)::int as count from ascel_audit where action = 'project.created'");
  assert.equal(audit.rows[0].count, 2);
  await assert.rejects(db.transaction(async (transaction) => {
    await transaction.exec('set local role authenticated');
    await transaction.query('select * from public.ascel_projects');
  }), /permission denied/);
});
