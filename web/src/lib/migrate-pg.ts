import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { resolveMigrationDatabaseUrl } from "./database-url";

function migrationsDir(): string {
  return path.join(process.cwd(), "migrations");
}

/**
 * Idempotent Postgres migrator (advisory-locked). Safe to call on every cold start.
 * No-ops when no managed DB URL is configured.
 */
export async function migratePostgres(): Promise<{ applied: string[]; skipped: boolean }> {
  const url = resolveMigrationDatabaseUrl();
  if (!url) {
    return { applied: [], skipped: true };
  }

  const files = (await readdir(migrationsDir()).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (files.length === 0) {
    return { applied: [], skipped: true };
  }

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 });
  await client.connect();
  const applied: string[] = [];
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations")).rows.map(
        (r) => r.name,
      ),
    );
    for (const file of files.filter((f) => !done.has(f))) {
      await client.query("begin");
      try {
        await client.query(await readFile(path.join(migrationsDir(), file), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
        applied.push(file);
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    try {
      await client.query("select pg_advisory_unlock(7272741)");
    } catch {
      /* ignore */
    }
    await client.end().catch(() => undefined);
  }
  return { applied, skipped: false };
}
