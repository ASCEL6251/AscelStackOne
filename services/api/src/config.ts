type RateLimit = { limit(input: { key: string }): Promise<{ success: boolean }> };

export type Env = {
  DESKTOP_RATE_LIMIT: RateLimit;
  /** Authenticated panel requests, keyed by session. */
  API_RATE_LIMIT: RateLimit;
  /** Public website requests, keyed by client address. */
  PUBLIC_RATE_LIMIT: RateLimit;
  /** Comma-separated exact origins of the public website, e.g. https://ascelstack.com,https://www.ascelstack.com */
  SITE_ORIGINS?: string;
  /** Cloudflare Turnstile secret for the website enquiry form. Server-only. */
  TURNSTILE_SECRET_KEY?: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;
  CLERK_SECRET_KEY: string;
  CLERK_ISSUER: string;
  BROWSER_AUTH_ORIGIN: string;
} & Partial<Record<`FOUNDER_${FounderRole}_EMAIL`, string>>;

const founderRoles = ['CEO', 'CTO', 'CFO', 'COO', 'CMO'] as const;
type FounderRole = (typeof founderRoles)[number];

export function founderRole(env: Env, email: string): FounderRole | null {
  const candidates = founderRoles.filter((role) => env[`FOUNDER_${role}_EMAIL`]?.trim().toLowerCase() === email);
  return candidates.length === 1 ? candidates[0] : null;
}

export function configuredOrigin(value: string, allowLoopback = false): string {
  const url = new URL(value);
  const loopback = allowLoopback && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((!loopback && url.protocol !== 'https:') || url.origin !== value) {
    throw new Error('Invalid service origin');
  }
  return url.origin;
}

/** Exact allowed website origins. Each must be https (http only for localhost). */
export function siteOrigins(env: Env): string[] {
  return (env.SITE_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean).flatMap((value) => {
    try {
      return [configuredOrigin(value, true)];
    } catch {
      return [];
    }
  });
}
