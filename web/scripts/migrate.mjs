/**
 * Build/CI migrate helper. Uses the same env names as runtime (DATABASE_URL / POSTGRES_URL / …).
 * Never fails the build when no DB is configured or the DB is unreachable — Vercel cold starts
 * re-run migrations via ensureReady().
 */
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

function resolveMigrationUrl() {
  return (
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    ""
  );
}

const url = resolveMigrationUrl();
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();

if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do (no DATABASE_URL/POSTGRES_URL)");
  process.exit(0);
}

const client = new pg.Client({
  connectionString: url,
  connectionTimeoutMillis: 15_000,
});

try {
  await client.connect();
} catch (error) {
  console.warn(
    "migrate: DB unreachable during build — will migrate on first request:",
    error instanceof Error ? error.message : error,
  );
  process.exit(0);
}

try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
  console.log("migrate: up to date");
} catch (error) {
  console.warn(
    "migrate: failed during build — will retry on first request:",
    error instanceof Error ? error.message : error,
  );
  process.exit(0);
} finally {
  try {
    await client.query("select pg_advisory_unlock(7272741)");
  } catch {
    /* ignore */
  }
  await client.end().catch(() => undefined);
}
