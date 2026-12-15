/**
 * Resolve Postgres connection strings from common Vercel / Neon env names.
 * Prefer non-pooling URLs for migrations when available.
 */

export function resolveDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    ""
  );
}

export function resolveMigrationDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    ""
  );
}

export function hasManagedPostgres(): boolean {
  return resolveDatabaseUrl() !== "";
}

export function isVercelRuntime(): boolean {
  return (process.env.VERCEL?.trim() ?? "") !== "" || (process.env.VERCEL_ENV?.trim() ?? "") !== "";
}

export function isProductionBuild(): boolean {
  return (
    process.env.npm_lifecycle_event === "build" ||
    process.env.NEXT_PHASE === "phase-production-build"
  );
}

/** True when running without managed Postgres (PGlite /tmp demo). */
export function isEphemeralDemo(): boolean {
  return !hasManagedPostgres();
}
