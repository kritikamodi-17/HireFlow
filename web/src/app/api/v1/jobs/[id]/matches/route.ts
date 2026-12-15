import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { scoreMatch } from "@/lib/matching";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const jobs = await sql<{
      id: string;
      description: string;
      required_skills: string[];
      embedding: number[];
    }>(`select id, description, required_skills, embedding from jobs where id = $1 and tenant_id = $2`, [
      id,
      user.tenant_id,
    ]);
    if (!jobs[0]) return error("Not found", 404);
    const job = jobs[0];

    const apps = await sql<{
      application_id: string;
      candidate_id: string;
      full_name: string;
      email: string;
      skills: string[];
      resume_text: string;
      embedding: number[];
      stage: string;
      match_score: number;
      match_explanation: string;
    }>(
      `select a.id as application_id, c.id as candidate_id, c.full_name, c.email, c.skills,
              c.resume_text, c.embedding, a.stage, a.match_score, a.match_explanation
       from applications a
       join candidates c on c.id = a.candidate_id
       where a.job_id = $1 and a.tenant_id = $2`,
      [id, user.tenant_id],
    );

    // Also rank unmatched candidates in tenant for discovery
    const unmatched = await sql<{
      candidate_id: string;
      full_name: string;
      email: string;
      skills: string[];
      resume_text: string;
      embedding: number[];
    }>(
      `select c.id as candidate_id, c.full_name, c.email, c.skills, c.resume_text, c.embedding
       from candidates c
       where c.tenant_id = $1
         and not exists (
           select 1 from applications a where a.job_id = $2 and a.candidate_id = c.id
         )
       limit 40`,
      [user.tenant_id, id],
    );

    const rankedApps = apps
      .map((a) => {
        const scored =
          a.match_score > 0
            ? { score: a.match_score, explanation: a.match_explanation }
            : scoreMatch(job, a);
        return {
          ...a,
          match_score: scored.score,
          match_explanation: scored.explanation,
          source: "application" as const,
        };
      })
      .sort((a, b) => b.match_score - a.match_score);

    const rankedPool = unmatched
      .map((c) => {
        const scored = scoreMatch(job, c);
        return {
          application_id: null,
          ...c,
          stage: null,
          match_score: scored.score,
          match_explanation: scored.explanation,
          source: "talent_pool" as const,
        };
      })
      .sort((a, b) => b.match_score - a.match_score)
      .slice(0, 20);

    return json({ jobId: id, matches: [...rankedApps, ...rankedPool] });
  });
}
