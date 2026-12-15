import { sql } from "./db";
import { scoreMatch } from "./matching";

export async function findRediscoveryMatches(
  tenantId: string,
  job: { id: string; description: string; required_skills: string[]; embedding?: number[] },
  limit = 20,
) {
  const candidates = await sql<{
    id: string;
    full_name: string;
    email: string;
    skills: string[];
    resume_text: string;
    embedding: number[];
    source: string;
  }>(
    `select c.id, c.full_name, c.email, c.skills, c.resume_text, c.embedding, c.source
     from candidates c
     where c.tenant_id = $1
       and not exists (
         select 1 from applications a
         where a.job_id = $2 and a.candidate_id = c.id
       )
     limit 400`,
    [tenantId, job.id],
  );

  const ranked = candidates
    .map((c) => {
      const { score, explanation } = scoreMatch(job, {
        resume_text: c.resume_text,
        skills: c.skills,
        embedding: c.embedding,
      });
      return {
        candidateId: c.id,
        fullName: c.full_name,
        email: c.email,
        skills: c.skills,
        source: c.source,
        matchScore: score,
        matchExplanation: explanation,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit);

  return ranked;
}
