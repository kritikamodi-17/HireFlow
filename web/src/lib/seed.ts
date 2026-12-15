import { hashPassword } from "./auth";
import { getDemoPassword } from "./crypto-secret";
import { hasManagedPostgres, isVercelRuntime } from "./database-url";
import { sql } from "./db";
import { embedText, extractSkills, scoreMatch } from "./matching";

/** Full seed locally / with Neon; leaner seed for ephemeral PGlite on Vercel cold starts. */
function candidateSeedCount(): number {
  const override = Number(process.env.HIREFLOW_SEED_CANDIDATES ?? "");
  if (Number.isFinite(override) && override > 0) return Math.min(Math.floor(override), 500);
  if (isVercelRuntime() && !hasManagedPostgres()) return 80;
  return 500;
}

const FIRST = [
  "Ava", "Noah", "Mia", "Liam", "Zoe", "Ethan", "Ivy", "Owen", "Luna", "Kai",
  "Nora", "Leo", "Aria", "Eli", "Mila", "Jay", "Chloe", "Omar", "Sophie", "Ravi",
];
const LAST = [
  "Chen", "Patel", "Nguyen", "Garcia", "Kim", "Brooks", "Singh", "Anders", "Rivera", "Walsh",
  "Diaz", "Park", "Morris", "Khan", "Bailey", "Torres", "Reed", "Hughes", "Costa", "Shah",
];
const SKILL_POOLS = [
  ["TypeScript", "React", "Next.js", "Node.js", "SQL"],
  ["Java", "Spring", "Kafka", "MySQL", "Docker"],
  ["Python", "Machine Learning", "NLP", "AWS", "SQL"],
  ["Go", "Kubernetes", "Redis", "System Design", "REST"],
  ["Product Management", "Communication", "Leadership", "SQL", "Salesforce"],
  ["Recruiting", "Sourcing", "Communication", "Salesforce", "REST"],
];
const JOB_TITLES = [
  "Senior Frontend Engineer", "Backend Platform Engineer", "Full-Stack Developer",
  "Data Engineer", "ML Engineer", "DevOps Engineer", "Product Manager",
  "Technical Recruiter", "Staff Software Engineer", "Solutions Architect",
  "Mobile Engineer", "Security Engineer", "QA Automation Engineer",
  "Customer Success Engineer", "Analytics Engineer", "Engineering Manager",
  "Growth Engineer", "Infrastructure Engineer", "AI Applied Scientist", "SRE",
];
const STAGES = ["APPLIED", "CONTACTED", "SCREENED", "INTERVIEW", "HIRED", "REJECTED"] as const;

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}

function resumeFor(name: string, skills: string[], title: string, years: number): string {
  return `${name} is an experienced ${title.toLowerCase()} with ${years} years of experience and deep work in ${skills.join(", ")}.
Built production systems, collaborated across product and design, and shipped measurable outcomes.
Comfortable with remote collaboration, code review, and mentoring. Open to new opportunities.`;
}

export async function seedDatabase(): Promise<void> {
  const demoPassword = await getDemoPassword();
  const passwordHash = await hashPassword(demoPassword);

  const tenants = [
    { name: "Acme Recruiting", slug: "acme" },
    { name: "BrightLabs", slug: "brightlabs" },
    { name: "NovaHire", slug: "novahire" },
  ];

  const tenantIds: string[] = [];
  for (const t of tenants) {
    const rows = await sql<{ id: string }>(
      `insert into tenants (name, slug) values ($1,$2) returning id`,
      [t.name, t.slug],
    );
    tenantIds.push(rows[0].id);
  }

  const acme = tenantIds[0];

  const users = [
    { tenant_id: acme, email: "recruiter@acme.com", full_name: "Riley Recruiter", role: "RECRUITER" },
    { tenant_id: acme, email: "admin@acme.com", full_name: "Alex Admin", role: "ADMIN" },
    { tenant_id: tenantIds[1], email: "recruiter@brightlabs.com", full_name: "Blake Recruiter", role: "RECRUITER" },
    { tenant_id: tenantIds[2], email: "recruiter@novahire.com", full_name: "Nina Recruiter", role: "RECRUITER" },
  ];

  const userIds: string[] = [];
  for (const u of users) {
    const rows = await sql<{ id: string }>(
      `insert into users (tenant_id, email, password_hash, full_name, role)
       values ($1,$2,$3,$4,$5) returning id`,
      [u.tenant_id, u.email, passwordHash, u.full_name, u.role],
    );
    userIds.push(rows[0].id);
  }

  // ~20 jobs across tenants (majority on acme)
  const jobs: { id: string; tenant_id: string; title: string; skills: string[]; description: string }[] = [];
  // Map titles to sensible skill pools (not round-robin mismatch)
  const titleSkillIndex = (title: string, fallback: number): number => {
    const t = title.toLowerCase();
    if (t.includes("frontend") || t.includes("mobile") || t.includes("growth")) return 0;
    if (t.includes("backend") || t.includes("platform") || t.includes("security") || t.includes("qa") || t.includes("sre") || t.includes("infra")) return 1;
    if (t.includes("data") || t.includes("ml") || t.includes("ai") || t.includes("analytics")) return 2;
    if (t.includes("devops") || t.includes("staff") || t.includes("solutions") || t.includes("full-stack")) return 3;
    if (t.includes("product") || t.includes("manager") || t.includes("success")) return 4;
    if (t.includes("recruiter")) return 5;
    return fallback % SKILL_POOLS.length;
  };

  for (let i = 0; i < 20; i++) {
    const tenant_id = i < 12 ? acme : tenantIds[1 + (i % 2)];
    const title = JOB_TITLES[i];
    const skills = SKILL_POOLS[titleSkillIndex(title, i)];
    const description = `We are hiring a ${title} to join our team. You will own delivery across ${skills.join(", ")}.
Ideal candidates bring strong communication, ownership, and production experience.`;
    const embedding = embedText(`${description} ${skills.join(" ")}`);
    const rows = await sql<{ id: string }>(
      `insert into jobs (tenant_id, title, description, location, status, required_skills, embedding, created_by)
       values ($1,$2,$3,$4,'OPEN',$5,$6,$7) returning id`,
      [
        tenant_id,
        title,
        description,
        i % 3 === 0 ? "Remote" : i % 3 === 1 ? "San Francisco, CA" : "New York, NY",
        skills,
        embedding,
        userIds[0],
      ],
    );
    jobs.push({ id: rows[0].id, tenant_id, title, skills, description });

    const questions = [
      "How many years of relevant experience do you have?",
      `Describe a project where you used ${skills[0]}.`,
      "What is your earliest start date?",
      "Are you open to the listed location / remote setup?",
      "What compensation range are you targeting?",
    ];
    for (let q = 0; q < questions.length; q++) {
      await sql(
        `insert into screening_questions (tenant_id, job_id, question_order, prompt)
         values ($1,$2,$3,$4)`,
        [tenant_id, rows[0].id, q + 1, questions[q]],
      );
    }

    // interview slots
    for (let s = 0; s < 6; s++) {
      const start = new Date(Date.now() + (s + 1) * 24 * 60 * 60 * 1000);
      start.setHours(10 + (s % 4), 0, 0, 0);
      const end = new Date(start.getTime() + 45 * 60 * 1000);
      await sql(
        `insert into interview_slots (tenant_id, job_id, starts_at, ends_at)
         values ($1,$2,$3,$4)`,
        [tenant_id, rows[0].id, start.toISOString(), end.toISOString()],
      );
    }
  }

  // Candidates (full ~500 with managed Postgres; leaner on ephemeral Vercel PGlite)
  const totalCandidates = candidateSeedCount();
  const acmeShare = Math.floor(totalCandidates * 0.72);
  const candidateIds: { id: string; tenant_id: string; email: string; skills: string[]; resume: string; name: string }[] = [];
  for (let i = 0; i < totalCandidates; i++) {
    const tenant_id = i < acmeShare ? acme : tenantIds[1 + (i % 2)];
    const first = pick(FIRST, i);
    const last = pick(LAST, Math.floor(i / FIRST.length));
    const name = `${first} ${last}`;
    const skills = pick(SKILL_POOLS, i + 3);
    const title = pick(JOB_TITLES, i + 5);
    const years = 2 + (i % 8);
    const resume = resumeFor(name, skills, title, years);
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`;
    const embedding = embedText(`${resume} ${skills.join(" ")}`);
    const rows = await sql<{ id: string }>(
      `insert into candidates (tenant_id, email, full_name, phone, resume_text, skills, embedding, source)
       values ($1,$2,$3,$4,$5,$6,$7,'SEED') returning id`,
      [tenant_id, email, name, `+1555${String(1000000 + i).slice(-7)}`, resume, skills, embedding],
    );
    candidateIds.push({
      id: rows[0].id,
      tenant_id,
      email,
      skills,
      resume,
      name,
    });
  }

  // Applications across stages for acme jobs
  const acmeJobs = jobs.filter((j) => j.tenant_id === acme);
  const acmeCandidates = candidateIds.filter((c) => c.tenant_id === acme);
  const perJob = Math.max(6, Math.floor(acmeCandidates.length / Math.max(acmeJobs.length, 1)));
  let appCount = 0;
  for (let j = 0; j < acmeJobs.length; j++) {
    const job = acmeJobs[j];
    const batch = acmeCandidates.slice(j * perJob, j * perJob + perJob + 2);
    for (let k = 0; k < batch.length; k++) {
      const cand = batch[k];
      const { score, explanation } = scoreMatch(
        { description: job.description, required_skills: job.skills },
        { resume_text: cand.resume, skills: cand.skills },
      );
      const stage = STAGES[(j + k) % STAGES.length];
      const rows = await sql<{ id: string }>(
        `insert into applications
          (tenant_id, job_id, candidate_id, stage, match_score, match_explanation, resume_text, screening_complete, hired_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (job_id, candidate_id) do nothing
         returning id`,
        [
          acme,
          job.id,
          cand.id,
          stage,
          score,
          explanation,
          cand.resume,
          ["SCREENED", "INTERVIEW", "HIRED"].includes(stage),
          stage === "HIRED" ? new Date().toISOString() : null,
        ],
      );
      if (rows[0]) appCount += 1;
    }
  }

  // Per-channel templates
  const templates = [
    {
      channel: "EMAIL",
      name: "Role intro",
      body: "Hi {{firstName}}, we have an opening for {{jobTitle}} at {{company}}. Interested in a quick chat?",
    },
    {
      channel: "SMS",
      name: "SMS nudge",
      body: "Hi {{firstName}} — {{company}} hiring {{jobTitle}}. Reply YES to learn more.",
    },
    {
      channel: "WHATSAPP",
      name: "WhatsApp intro",
      body: "Hey {{firstName}}! {{company}} is hiring a {{jobTitle}}. Tap reply if you'd like details.",
    },
  ];
  for (const t of templates) {
    for (const tenantId of tenantIds) {
      await sql(
        `insert into message_templates (tenant_id, channel, name, body)
         values ($1,$2,$3,$4)
         on conflict (tenant_id, channel, name) do nothing`,
        [tenantId, t.channel, t.name, t.body],
      );
    }
  }

  // Sample campaign + messages
  const campaign = await sql<{ id: string }>(
    `insert into campaigns (tenant_id, job_id, name, channel, template_body, status, created_by)
     values ($1,$2,$3,'EMAIL',$4,'COMPLETED',$5) returning id`,
    [
      acme,
      acmeJobs[0]?.id ?? null,
      "Spring outreach",
      "Hi {{firstName}}, we have an exciting role that matches your background. Interested in a quick chat?",
      userIds[0],
    ],
  );

  for (let i = 0; i < 12; i++) {
    const cand = acmeCandidates[i];
    await sql(
      `insert into campaign_recipients (tenant_id, campaign_id, candidate_id)
       values ($1,$2,$3)`,
      [acme, campaign[0].id, cand.id],
    );
    await sql(
      `insert into message_logs
        (tenant_id, campaign_id, candidate_id, channel, direction, to_address, subject, body, status, sent_at, follow_up_at, follow_up_sent)
       values ($1,$2,$3,'EMAIL','OUTBOUND',$4,$5,$6,'DELIVERED', now() - interval '2 days', now() - interval '1 hour', $7)`,
      [
        acme,
        campaign[0].id,
        cand.id,
        cand.email,
        "Spring outreach",
        `Hi ${cand.name}, we have an exciting role that matches your background. Interested in a quick chat?`,
        i % 3 === 0,
      ],
    );
    if (i % 4 === 0) {
      await sql(
        `insert into message_logs
          (tenant_id, campaign_id, candidate_id, channel, direction, to_address, subject, body, status, sent_at)
         values ($1,$2,$3,'EMAIL','INBOUND',$4,$5,$6,'REPLIED', now() - interval '1 day')`,
        [acme, campaign[0].id, cand.id, "recruiter@acme.com", "Re: Spring outreach", "Yes — I'd love to learn more!"],
      );
    }
  }

  await sql(
    `insert into analytics_events (tenant_id, event_type, payload)
     values ($1,'seed.complete',$2::jsonb)`,
    [acme, JSON.stringify({ jobs: jobs.length, candidates: candidateIds.length, applications: appCount })],
  );

  console.log(
    `Seeded ${tenants.length} tenants, ${jobs.length} jobs, ${candidateIds.length} candidates, ~${appCount} applications`,
  );
}

/** Used by CLI seed script; also re-exports skill helper for apply flow. */
export { extractSkills };
