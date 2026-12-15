import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { enqueueStageChangeWebhooks, processWebhookDeliveries } from "@/lib/webhooks";

type Ctx = { params: Promise<{ jobId: string }> };

const STAGES = ["APPLIED", "CONTACTED", "SCREENED", "INTERVIEW", "HIRED", "REJECTED"];

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { jobId } = await ctx.params;
    const job = await sql(`select id, title from jobs where id = $1 and tenant_id = $2`, [
      jobId,
      user.tenant_id,
    ]);
    if (!job[0]) return error("Not found", 404);

    const apps = await sql(
      `select a.id, a.stage, a.match_score, a.match_explanation, a.updated_at,
              a.voice_score, a.voice_completed_at,
              c.id as candidate_id, c.full_name, c.email, c.skills
       from applications a
       join candidates c on c.id = a.candidate_id
       where a.job_id = $1 and a.tenant_id = $2
       order by a.match_score desc`,
      [jobId, user.tenant_id],
    );

    const columns = Object.fromEntries(STAGES.map((s) => [s, [] as typeof apps]));
    for (const app of apps) {
      const stage = String((app as { stage: string }).stage);
      (columns[stage] ??= []).push(app);
    }
    return json({ job: job[0], stages: STAGES, columns });
  });
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { jobId } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const applicationId = String(body.applicationId ?? "");
    const stage = String(body.stage ?? "");
    if (!applicationId || !STAGES.includes(stage)) return error("applicationId and valid stage required");

    const before = await sql<{ stage: string }>(
      `select stage from applications where id = $1 and job_id = $2 and tenant_id = $3`,
      [applicationId, jobId, user.tenant_id],
    );
    if (!before[0]) return error("Not found", 404);

    const rows = await sql(
      `update applications
       set stage = $3,
           hired_at = case when $3 = 'HIRED' then coalesce(hired_at, now()) else hired_at end,
           updated_at = now()
       where id = $1 and job_id = $2 and tenant_id = $4
       returning *`,
      [applicationId, jobId, stage, user.tenant_id],
    );
    if (!rows[0]) return error("Not found", 404);

    await enqueueStageChangeWebhooks({
      tenantId: user.tenant_id,
      applicationId,
      jobId,
      stage,
      previousStage: before[0].stage,
    });
    await processWebhookDeliveries(10);

    return json(rows[0]);
  });
}
