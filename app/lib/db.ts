import { drizzle } from 'drizzle-orm/d1';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { env } from '~/lib/env';
import * as schema from '~/db/schema';
import { createLogger } from '~/lib/logger';

const logger = createLogger('db');

let _db: DrizzleD1Database<typeof schema> | null = null;

export function getDb(): DrizzleD1Database<typeof schema> {
  if (!_db) {
    _db = drizzle(env.DB, { schema });
  }
  return _db;
}

export const db = new Proxy({} as DrizzleD1Database<typeof schema>, {
  get(_target, prop) {
    return (getDb() as Record<string | symbol, unknown>)[prop];
  },
});

export interface ErrorRecord {
  type: 'server' | 'client';
  service: string;
  app?: string;
  url?: string;
  metadata?: Record<string, unknown>;
}

export async function logError(error: unknown, opts: ErrorRecord): Promise<void> {
  const msg = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? (error.stack ?? '') : '';

  try {
    await env.ERRORS.prepare(
      `INSERT INTO errors (timestamp, type, service, app, message, stack, url, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        new Date().toISOString(),
        opts.type,
        opts.service,
        opts.app ?? 'mogflix',
        msg,
        stack,
        opts.url ?? '',
        JSON.stringify(opts.metadata ?? {}),
      )
      .run();
  } catch (dbErr) {
    logger.error('Failed to write error to D1', dbErr, { originalMsg: msg });
  }
}
