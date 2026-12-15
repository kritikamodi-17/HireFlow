import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import {
  hasManagedPostgres,
  isProductionBuild,
  isVercelRuntime,
  resolveDatabaseUrl,
} from "./database-url";
import { migratePostgres } from "./migrate-pg";

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  hireflowReady?: boolean;
  hireflowReadyPromise?: Promise<void>;
  hireflowSeeded?: boolean;
  hireflowSeedPromise?: Promise<void>;
};

function migrationsDir(): string {
  return path.join(process.cwd(), "migrations");
}

function pgliteDataDir(): string {
  const override = process.env.PGLITE_DATA_DIR?.trim();
  if (override) return override;
  // Vercel FS is read-only except /tmp; local/dev keep .pglite in the project.
  if (isVercelRuntime() || process.env.NODE_ENV === "production") {
    return "/tmp/hireflow-pglite";
  }
  return path.join(process.cwd(), ".pglite");
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const databaseUrl = resolveDatabaseUrl();
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({
      connectionString: databaseUrl,
      max: 5,
      connectionTimeoutMillis: 15_000,
    });
    return (await cache.dbPool.query(text, params)).rows as T[];
  }

  // Published Cursor apps expect Postgres; Vercel demo may use PGlite under /tmp.
  const publishedCursor = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" && !isVercelRuntime();
  if (publishedCursor && !isProductionBuild()) {
    throw new Error(
      "DATABASE_URL is not set: declare the database in cursor-app.json and publish again",
    );
  }

  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const dataDir = pgliteDataDir();
  if (dataDir.startsWith("/tmp") || dataDir.includes("hireflow-pglite")) {
    await mkdir(dataDir, { recursive: true }).catch(() => undefined);
  }
  const db = new PGlite(dataDir);
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map(
        (r) => r.name,
      ),
    );
    const files = (await readdir(migrationsDir()).catch(() => []))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(path.join(migrationsDir(), file), "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

/**
 * Migrate (Postgres if configured) + seed once. Idempotent; safe on every request path.
 */
export async function ensureReady(): Promise<void> {
  if (cache.hireflowReady) return;
  if (cache.hireflowReadyPromise) return cache.hireflowReadyPromise;
  cache.hireflowReadyPromise = (async () => {
    if (hasManagedPostgres()) {
      try {
        const result = await migratePostgres();
        if (result.applied.length > 0) {
          console.log(`migrate: applied ${result.applied.join(", ")}`);
        }
      } catch (error) {
        // First-request migrate can race; retry once after a short wait.
        console.warn("migrate: first attempt failed, retrying", error);
        await new Promise((r) => setTimeout(r, 500));
        await migratePostgres();
      }
    }
    await ensureSeeded();
    cache.hireflowReady = true;
  })().finally(() => {
    cache.hireflowReadyPromise = undefined;
  });
  return cache.hireflowReadyPromise;
}

export async function ensureSeeded(): Promise<void> {
  if (cache.hireflowSeeded) return;
  if (cache.hireflowSeedPromise) return cache.hireflowSeedPromise;
  cache.hireflowSeedPromise = (async () => {
    // Ensure schema exists for PGlite before counting (startLocal runs migrations).
    const rows = await sql<{ count: string }>("select count(*)::text as count from tenants");
    if (Number(rows[0]?.count ?? 0) === 0) {
      const { seedDatabase } = await import("./seed");
      await seedDatabase();
    }
    cache.hireflowSeeded = true;
  })().finally(() => {
    cache.hireflowSeedPromise = undefined;
  });
  return cache.hireflowSeedPromise;
}
