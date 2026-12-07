import { neon } from '@neondatabase/serverless';
import { AlertService } from '../service.js';
import { MemoryStore } from './memory.js';
import { PostgresStore } from './postgres.js';

let service: Promise<AlertService> | null = null;

/** Neon's Vercel integration sets DATABASE_URL; POSTGRES_URL is the older name. */
export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

/**
 * The service for this server instance: Postgres when a database URL is set,
 * otherwise an in-memory store (fine locally; on Vercel, sandboxes then reset now and then).
 */
export function getService(): Promise<AlertService> {
  service ??= (async () => {
    const url = databaseUrl();
    if (!url) return new AlertService(new MemoryStore());
    const sql = neon(url);
    const store = new PostgresStore((text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]>);
    await store.ensureSchema();
    return new AlertService(store);
  })().catch((error) => {
    service = null;
    throw error;
  });
  return service;
}
