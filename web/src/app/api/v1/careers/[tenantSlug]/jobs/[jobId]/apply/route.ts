import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";
import { embedText, extractSkills, scoreMatch } from "@/lib/matching";

type Ctx = { params: Promise<{ tenantSlug: string; jobId: string }> };

async function readResumeText(req: NextRequest): Promise<{
  fullName: string;
  email: string;
  phone: string;
  resumeText: string;
}> {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const fullName = String(form.get("fullName") ?? form.get("full_name") ?? "");
    const email = String(form.get("email") ?? "");
    const phone = String(form.get("phone") ?? "");
    let resumeText = String(form.get("resumeText") ?? form.get("resume_text") ?? "");
    const file = form.get("resume");
    if (file && typeof file !== "string") {
      const buf = Buffer.from(await file.arrayBuffer());
      const name = file.name?.toLowerCase() || "";
      if (name.endsWith(".pdf")) {
        try {
          const pdfParse = (await import("pdf-parse")).default;
          const parsed = await pdfParse(buf);
          resumeText = parsed.text || resumeText;
        } catch {
          resumeText = resumeText || buf.toString("utf8");
        }
      } else {
        resumeText = buf.toString("utf8") || resumeText;
      }
    }
    return { fullName, email, phone, resumeText };
  }
  const body = await req.json().catch(() => ({}));
  return {
    fullName: String(body.fullName ?? body.full_name ?? ""),
    email: String(body.email ?? ""),
    phone: String(body.phone ?? ""),
    resumeText: String(body.resumeText ?? body.resume_text ?? ""),
  };
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, jobId } = await ctx.params;
    const tenants = await sql<{ id: string }>(`select id from tenants where slug = $1`, [tenantSlug]);
    if (!tenants[0]) return error("Tenant not found", 404);
    const tenantId = tenants[0].id;

    const jobs = await sql<{
      id: string;
      description: string;
      required_skills: string[];
      embedding: number[];
    }>(`select id, description, required_skills, embedding from jobs where id = $1 and tenant_id = $2`, [
      jobId,
      tenantId,
    ]);
    if (!jobs[0]) return error("Job not found", 404);

    const { fullName, email, phone, resumeText } = await readResumeText(req);
    if (!fullName || !email || !resumeText) {
      return error("fullName, email, and resumeText (or resume file) required");
    }

    const skills = extractSkills(resumeText);
    const embedding = embedText(`${resumeText} ${skills.join(" ")}`);
    const scored = scoreMatch(jobs[0], { resume_text: resumeText, skills, embedding });

    const existing = await sql<{ id: string }>(
      `select id from candidates where tenant_id = $1 and lower(email) = lower($2)`,
      [tenantId, email],
    );
    let candidateId = existing[0]?.id;
    if (!candidateId) {
      const created = await sql<{ id: string }>(
        `insert into candidates (tenant_id, email, full_name, phone, resume_text, skills, embedding, source)
         values ($1,$2,$3,$4,$5,$6,$7,'APPLY') returning id`,
        [tenantId, email, fullName, phone || null, resumeText, skills, embedding],
      );
      candidateId = created[0].id;
    } else {
      await sql(
        `update candidates set full_name = $2, phone = coalesce($3, phone), resume_text = $4, skills = $5, embedding = $6
         where id = $1`,
        [candidateId, fullName, phone || null, resumeText, skills, embedding],
      );
    }

    const app = await sql<{ id: string }>(
      `insert into applications
        (tenant_id, job_id, candidate_id, stage, match_score, match_explanation, resume_text)
       values ($1,$2,$3,'APPLIED',$4,$5,$6)
       on conflict (job_id, candidate_id) do update set
         resume_text = excluded.resume_text,
         match_score = excluded.match_score,
         match_explanation = excluded.match_explanation,
         updated_at = now()
       returning id`,
      [tenantId, jobId, candidateId, scored.score, scored.explanation, resumeText],
    );

    return json(
      {
        applicationId: app[0].id,
        matchScore: scored.score,
        screenUrl: `/careers/${tenantSlug}/applications/${app[0].id}/screen`,
        interviewUrl: `/careers/${tenantSlug}/applications/${app[0].id}/interview`,
      },
      201,
    );
  });
}
