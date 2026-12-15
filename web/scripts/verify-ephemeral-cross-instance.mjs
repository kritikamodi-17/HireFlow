/**
 * Simulate two serverless isolates with separate PGlite dirs.
 * Login on A, call jobs/candidates/analytics/pipeline on B with A's token.
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { rmSync } from "node:fs";

const JWT = process.env.HIREFLOW_JWT_SECRET || "hireflow-verify-jwt-secret-32b!!";
const DEMO_PW = process.env.HIREFLOW_DEMO_PASSWORD || "HireFlow-Demo!";
const PORT_A = 3111;
const PORT_B = 3112;
const DIR_A = "/tmp/hireflow-verify-a";
const DIR_B = "/tmp/hireflow-verify-b";

function startServer(port, dataDir) {
  const child = spawn("npx", ["next", "start", "-p", String(port)], {
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...process.env,
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "production",
      PGLITE_DATA_DIR: dataDir,
      HIREFLOW_JWT_SECRET: JWT,
      HIREFLOW_DEMO_PASSWORD: DEMO_PW,
      HIREFLOW_SEED_CANDIDATES: "80",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => undefined);
  child.stderr.on("data", () => undefined);
  return child;
}

async function waitReady(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/login`);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await sleep(500);
  }
  throw new Error(`Server on ${port} did not become ready`);
}

async function main() {
  rmSync(DIR_A, { recursive: true, force: true });
  rmSync(DIR_B, { recursive: true, force: true });

  const a = startServer(PORT_A, DIR_A);
  const b = startServer(PORT_B, DIR_B);
  const stop = () => {
    a.kill("SIGTERM");
    b.kill("SIGTERM");
  };
  process.on("exit", stop);

  try {
    await Promise.all([waitReady(PORT_A), waitReady(PORT_B)]);

    const t0 = Date.now();
    const login = await fetch(`http://127.0.0.1:${PORT_A}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "recruiter@acme.com", password: DEMO_PW }),
    });
    const loginJson = await login.json();
    if (!login.ok || !loginJson.token) {
      throw new Error(`login failed: ${JSON.stringify(loginJson)}`);
    }
    const loginMs = Date.now() - t0;
    const token = loginJson.token;
    const tenantId = loginJson.user?.tenant_id;
    console.log(`login_ok tenant=${tenantId} login+seed_ms≈${loginMs}`);

    // Warm B (own seed)
    const warm = Date.now();
    await fetch(`http://127.0.0.1:${PORT_B}/api/v1/auth/demo-info`);
    console.log(`instance_b_seed_ms≈${Date.now() - warm}`);

    const headers = { authorization: `Bearer ${token}` };
    const jobs = await (await fetch(`http://127.0.0.1:${PORT_B}/api/v1/jobs`, { headers })).json();
    const candidates = await (
      await fetch(`http://127.0.0.1:${PORT_B}/api/v1/candidates`, { headers })
    ).json();
    const analytics = await (
      await fetch(`http://127.0.0.1:${PORT_B}/api/v1/analytics/overview`, { headers })
    ).json();
    const templates = await (
      await fetch(`http://127.0.0.1:${PORT_B}/api/v1/templates`, { headers })
    ).json();

    const jobList = Array.isArray(jobs) ? jobs : jobs.jobs || jobs.items || [];
    const firstJobId = jobList[0]?.id;
    if (!firstJobId) throw new Error(`no jobs on B: ${JSON.stringify(jobs).slice(0, 200)}`);
    const pipeline = await (
      await fetch(`http://127.0.0.1:${PORT_B}/api/v1/pipeline/${firstJobId}`, { headers })
    ).json();

    const candList = Array.isArray(candidates)
      ? candidates
      : candidates.candidates || candidates.items || [];
    const tmplList = Array.isArray(templates)
      ? templates
      : templates.templates || templates.items || [];
    const columns = pipeline.columns || {};
    const pipeCount = Object.values(columns).reduce(
      (n, col) => n + (Array.isArray(col) ? col.length : 0),
      0,
    );

    const results = {
      jobs: jobList.length,
      candidates: candList.length,
      templates: tmplList.length,
      pipeline: pipeCount,
      analyticsOpenJobs: Number(analytics.openJobs ?? analytics.open_jobs ?? 0),
      analyticsCandidates: Number(analytics.candidates ?? 0),
      tenantId,
      firstJobTenant: jobList[0]?.tenant_id,
    };
    console.log("cross_instance", JSON.stringify(results));

    if (results.jobs < 1) throw new Error("jobs empty on B");
    if (results.candidates < 1) throw new Error("candidates empty on B");
    if (results.templates < 1) throw new Error("templates empty on B");
    if (results.pipeline < 1) throw new Error("pipeline empty on B");
    if (results.firstJobTenant && results.firstJobTenant !== tenantId) {
      throw new Error(`tenant mismatch jwt=${tenantId} job=${results.firstJobTenant}`);
    }
    if (!(results.analyticsOpenJobs > 0 || results.analyticsCandidates > 0)) {
      throw new Error(`analytics empty on B: ${JSON.stringify(analytics)}`);
    }
    console.log("verify-ephemeral-cross-instance: PASS");
  } finally {
    stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
