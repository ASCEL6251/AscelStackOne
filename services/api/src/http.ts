import type { Context } from 'hono';
import { z } from 'zod';
import type { Env } from './config';

export type AppEnv = { Bindings: Env; Variables: { tokenHash: string } };
export type C = Context<AppEnv>;

export const keySchema = z.string().regex(/^[0-9a-f]{64}$/);
export const idSchema = z.uuid();

export function bearer(c: C) {
  return c.req.header('authorization')?.match(/^Bearer ([^\s,]+)$/i)?.[1] ?? '';
}

export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Parses a JSON body against a strict schema; undefined means the request is invalid. */
export async function body<T extends z.ZodType>(c: C, schema: T): Promise<z.infer<T> | undefined> {
  if (c.req.header('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return undefined;
  const data: unknown = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : undefined;
}

const cursorSchema = z.strictObject({ created_at: z.iso.datetime({ offset: true }), id: idSchema });
export type Cursor = z.infer<typeof cursorSchema>;

export function readCursor(opaque: string): Cursor | undefined {
  if (opaque.length > 256) return undefined;
  try {
    return cursorSchema.parse(JSON.parse(atob(opaque)));
  } catch {
    return undefined;
  }
}

export function writeCursor(row: { created_at?: unknown; id?: unknown } | undefined) {
  return row ? btoa(JSON.stringify({ created_at: row.created_at, id: row.id })) : null;
}
