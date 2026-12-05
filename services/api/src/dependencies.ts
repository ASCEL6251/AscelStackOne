import { createClerkClient, verifyToken } from '@clerk/backend';
import { configuredOrigin, type Env } from './config';

export type Identity = { id: string; email: string };
export type Rpc = <Result>(name: string, parameters: Record<string, unknown>) => Promise<Result>;
export type Dependencies = {
  rpc: (env: Env) => Rpc;
  authenticate: (env: Env, token: string) => Promise<Identity | null>;
  /** Verifies a Cloudflare Turnstile token. Fails closed when no secret is configured. */
  verifyHuman: (env: Env, token: string, address: string | undefined) => Promise<boolean>;
};

export const productionDependencies: Dependencies = {
  rpc: (env) => async <Result>(name: string, parameters: Record<string, unknown>) => {
    const base = configuredOrigin(env.SUPABASE_URL, true);
    if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing database credentials');
    const response = await fetch(new URL('/rest/v1/rpc/' + name, base), {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(parameters),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('Database request failed');
    return response.status === 204 ? undefined as Result : await response.json() as Result;
  },
  async verifyHuman(env, token, address) {
    if (!env.TURNSTILE_SECRET_KEY || !token || token.length > 2048) return false;
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET_KEY);
    form.append('response', token);
    if (address) form.append('remoteip', address);
    try {
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(8_000),
      });
      const result = await response.json() as { success?: boolean };
      return response.ok && result.success === true;
    } catch {
      return false;
    }
  },
  async authenticate(env, token) {
    const origin = configuredOrigin(env.BROWSER_AUTH_ORIGIN, true);
    const issuer = configuredOrigin(env.CLERK_ISSUER);
    if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY) throw new Error('Missing Clerk credentials');
    let userId: string;
    let sessionId: string;
    try {
      const claims = await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY, authorizedParties: [origin] });
      if (claims.iss !== issuer || claims.azp !== origin || !claims.sub || !claims.sid) return null;
      userId = claims.sub;
      sessionId = claims.sid;
    } catch {
      return null;
    }
    const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
    const [user, session] = await Promise.all([
      clerk.users.getUser(userId),
      clerk.sessions.getSession(sessionId),
    ]);
    const email = user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId);
    if (user.banned || user.locked || session.status !== 'active' || session.userId !== userId
      || email?.verification?.status !== 'verified') return null;
    return { id: user.id, email: email.emailAddress.trim().toLowerCase() };
  },
};
