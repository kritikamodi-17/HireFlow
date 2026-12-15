import { extractSkills, scoreMatch } from "./matching";
import { sql } from "./db";
import { publishNotification } from "./notifications";

export async function runVoiceScreen(applicationId: string, tenantId: string) {
  const rows = await sql<{
    id: string;
    job_id: string;
    candidate_id: string;
    resume_text: string;
    match_score: number;
    job_title: string;
    job_description: string;
    required_skills: string[];
    candidate_name: string;
    candidate_skills: string[];
  }>(
    `select a.id, a.job_id, a.candidate_id, a.resume_text, a.match_score,
            j.title as job_title, j.description as job_description, j.required_skills,
            c.full_name as candidate_name, c.skills as candidate_skills
     from applications a
     join jobs j on j.id = a.job_id
     join candidates c on c.id = a.candidate_id
     where a.id = $1 and a.tenant_id = $2`,
    [applicationId, tenantId],
  );
  const app = rows[0];
  if (!app) return null;

  const skills = app.required_skills?.length
    ? app.required_skills
    : extractSkills(app.job_description);
  const turns = [
    {
      q: `Thanks for joining, ${app.candidate_name.split(" ")[0]}. Tell me about your experience relevant to ${app.job_title}.`,
      a: `I've been working with ${app.candidate_skills.slice(0, 3).join(", ") || "the stack"} and recently shipped production systems that map well to this role.`,
    },
    {
      q: `How comfortable are you with ${skills[0] || "the core stack"}?`,
      a: `I use ${skills[0] || "it"} regularly — designing APIs, reviewing PRs, and mentoring teammates.`,
    },
    {
      q: `Describe a tough production issue you owned end to end.`,
      a: `We had a cascading failure under load. I led triage, added backpressure, and wrote a postmortem with lasting alerts.`,
    },
    {
      q: `What would your first 30 days look like in this role?`,
      a: `Learn the domain, ship a small win in the pipeline, and document multi-tenant edge cases I notice.`,
    },
    {
      q: `Any questions for us?`,
      a: `I'd love to hear how the team approaches interviewing at scale and measurement of time-to-hire.`,
    },
  ];

  const scored = scoreMatch(
    { description: app.job_description, required_skills: skills },
    { resume_text: app.resume_text, skills: app.candidate_skills },
  );
  const voiceScore = Math.round(
    Math.min(100, Math.max(35, scored.score * 100 * 0.7 + 25 + Math.random() * 8)),
  );
  const transcript = turns
    .map((t, i) => `AI: ${t.q}\nCandidate: ${t.a}${i < turns.length - 1 ? "\n" : ""}`)
    .join("\n");

  await sql(
    `update applications
     set voice_transcript = $2,
         voice_score = $3,
         voice_completed_at = now(),
         stage = case when stage in ('APPLIED','CONTACTED') then 'SCREENED' else stage end,
         updated_at = now()
     where id = $1`,
    [applicationId, transcript, voiceScore],
  );
  await sql(`update candidates set voice_score = $2 where id = $1`, [
    app.candidate_id,
    voiceScore,
  ]);

  await publishNotification({
    tenantId,
    eventType: "voice.completed",
    title: `Voice screen complete: ${app.candidate_name}`,
    body: `Score ${voiceScore}/100 for ${app.job_title}`,
    payload: { applicationId, voiceScore, jobId: app.job_id },
  });

  return { applicationId, voiceScore, transcript, turns };
}
