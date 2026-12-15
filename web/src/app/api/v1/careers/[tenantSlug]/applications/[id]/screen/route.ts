import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";

type Ctx = { params: Promise<{ tenantSlug: string; id: string }> };

async function loadApp(tenantSlug: string, id: string, token: string | null) {
  const tenants = await sql<{ id: string }>(`select id from tenants where slug = $1`, [tenantSlug]);
  if (!tenants[0]) return null;
  if (!token) return null;
  const apps = await sql<{
    id: string;
    job_id: string;
    tenant_id: string;
    screening_answers: { q: string; a: string }[];
    screening_complete: boolean;
    stage: string;
    access_token: string | null;
  }>(
    `select id, job_id, tenant_id, screening_answers, screening_complete, stage, access_token
     from applications where id = $1 and tenant_id = $2 and access_token = $3`,
    [id, tenants[0].id, token],
  );
  return apps[0] ?? null;
}

function tokenFrom(req: NextRequest, body?: { token?: string }) {
  return (
    req.nextUrl.searchParams.get("token") ||
    req.headers.get("x-application-token") ||
    body?.token ||
    null
  );
}

export async function GET(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const app = await loadApp(tenantSlug, id, tokenFrom(req));
    if (!app) return error("Not found or invalid access token", 404);
    const questions = await sql<{ question_order: number; prompt: string }>(
      `select question_order, prompt from screening_questions
       where job_id = $1 order by question_order`,
      [app.job_id],
    );
    return json({
      applicationId: app.id,
      screeningComplete: app.screening_complete,
      answers: app.screening_answers,
      questions,
    });
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const app = await loadApp(tenantSlug, id, tokenFrom(req, body));
    if (!app) return error("Not found or invalid access token", 404);
    const answer = String(body.answer ?? "").trim();
    const question = String(body.question ?? "").trim();
    if (!answer || !question) return error("question and answer required");

    const answers = Array.isArray(app.screening_answers) ? [...app.screening_answers] : [];
    answers.push({ q: question, a: answer });
    const questions = await sql<{ prompt: string }>(
      `select prompt from screening_questions where job_id = $1 order by question_order`,
      [app.job_id],
    );
    const complete = answers.length >= Math.min(questions.length, 5);
    await sql(
      `update applications
       set screening_answers = $2::jsonb,
           screening_complete = $3,
           stage = case when $3 and stage = 'APPLIED' then 'SCREENED' else stage end,
           updated_at = now()
       where id = $1`,
      [app.id, JSON.stringify(answers), complete],
    );

    const next = questions[answers.length]?.prompt ?? null;
    return json({
      answers,
      screeningComplete: complete,
      nextQuestion: next,
      interviewUrl: complete
        ? `/careers/${tenantSlug}/applications/${app.id}/interview?token=${app.access_token}`
        : null,
    });
  });
}
