import { ensureSeeded, sql } from "../src/lib/db";

async function main() {
  // Force re-seed only when empty; otherwise report counts.
  await ensureSeeded();
  const [tenants, jobs, candidates, apps] = await Promise.all([
    sql<{ c: string }>("select count(*)::text as c from tenants"),
    sql<{ c: string }>("select count(*)::text as c from jobs"),
    sql<{ c: string }>("select count(*)::text as c from candidates"),
    sql<{ c: string }>("select count(*)::text as c from applications"),
  ]);
  console.log({
    tenants: tenants[0].c,
    jobs: jobs[0].c,
    candidates: candidates[0].c,
    applications: apps[0].c,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
