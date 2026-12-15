import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { embedText } from "@/lib/matching";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const jobs = await sql(
      `select j.*,
              (select count(*) from applications a where a.job_id = j.id) as application_count
       from jobs j
       where j.tenant_id = $1
       order by j.created_at desc`,
      [user.tenant_id],
    );
    return json(jobs);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "").trim();
    if (!title) return error("Title required");
    const description = String(body.description ?? "");
    const location = String(body.location ?? "Remote");
    const requiredSkills: string[] = Array.isArray(body.requiredSkills)
      ? body.requiredSkills.map(String)
      : Array.isArray(body.skills)
        ? body.skills.map(String)
        : String(body.requiredSkills ?? body.skills ?? "")
            .split(",")
            .map((s: string) => s.trim())
            .filter(Boolean);
    const embedding = embedText(`${description} ${requiredSkills.join(" ")}`);
    const rows = await sql(
      `insert into jobs (tenant_id, title, description, location, status, required_skills, embedding, created_by)
       values ($1,$2,$3,$4,'OPEN',$5,$6,$7)
       returning *`,
      [user.tenant_id, title, description, location, requiredSkills, embedding, user.id],
    );
    const job = rows[0] as { id: string };
    const questions = [
      "How many years of relevant experience do you have?",
      `Describe a project where you used ${requiredSkills[0] || "your core stack"}.`,
      "What is your earliest start date?",
      "Are you open to the listed location / remote setup?",
      "What compensation range are you targeting?",
    ];
    for (let i = 0; i < questions.length; i++) {
      await sql(
        `insert into screening_questions (tenant_id, job_id, question_order, prompt)
         values ($1,$2,$3,$4)`,
        [user.tenant_id, job.id, i + 1, questions[i]],
      );
    }
    // Seed free interview slots so candidates can book immediately
    for (let s = 0; s < 6; s++) {
      const start = new Date(Date.now() + (s + 1) * 24 * 60 * 60 * 1000);
      start.setHours(10 + (s % 4), 0, 0, 0);
      const end = new Date(start.getTime() + 45 * 60 * 1000);
      await sql(
        `insert into interview_slots (tenant_id, job_id, starts_at, ends_at)
         values ($1,$2,$3,$4)`,
        [user.tenant_id, job.id, start.toISOString(), end.toISOString()],
      );
    }
    return json(rows[0], 201);
  });
}
