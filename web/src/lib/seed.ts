import { getDemoPassword } from "./crypto-secret";
import { hasManagedPostgres } from "./database-url";
import {
  daysFromEpoch,
  hashPasswordDeterministic,
  seedKey,
  uuidV5,
} from "./deterministic";
import { sql } from "./db";
import { embedText, extractSkills, scoreMatch } from "./matching";

/** Full seed with managed Postgres; leaner seed for ephemeral PGlite (Vercel /tmp). */
function candidateSeedCount(): number {
  const override = Number(process.env.HIREFLOW_SEED_CANDIDATES ?? "");
  if (Number.isFinite(override) && override > 0) return Math.min(Math.floor(override), 500);
  if (!hasManagedPostgres()) return 80;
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

function titleSkillIndex(title: string, fallback: number): number {
  const t = title.toLowerCase();
  if (t.includes("frontend") || t.includes("mobile") || t.includes("growth")) return 0;
  if (t.includes("backend") || t.includes("platform") || t.includes("security") || t.includes("qa") || t.includes("sre") || t.includes("infra")) return 1;
  if (t.includes("data") || t.includes("ml") || t.includes("ai") || t.includes("analytics")) return 2;
  if (t.includes("devops") || t.includes("staff") || t.includes("solutions") || t.includes("full-stack")) return 3;
  if (t.includes("product") || t.includes("manager") || t.includes("success")) return 4;
  if (t.includes("recruiter")) return 5;
  return fallback % SKILL_POOLS.length;
}

/**
 * Idempotent, fully deterministic seed so every serverless /tmp PGlite instance
 * produces identical primary keys (UUID v5) and the same JWT subject/tenant claims.
 */
export async function seedDatabase(): Promise<void> {
  const started = Date.now();
  const demoPassword = await getDemoPassword();
  const passwordHash = hashPasswordDeterministic(demoPassword);

  const useTx = !hasManagedPostgres();
  if (useTx) await sql("begin");
  try {
    const tenants = [
      { key: "acme", name: "Acme Recruiting", slug: "acme" },
      { key: "brightlabs", name: "BrightLabs", slug: "brightlabs" },
      { key: "novahire", name: "NovaHire", slug: "novahire" },
    ];

    const tenantIds: string[] = [];
    for (const t of tenants) {
      const id = uuidV5(seedKey("tenant", t.key));
      await sql(
        `insert into tenants (id, name, slug, created_at) values ($1,$2,$3,$4)
         on conflict (slug) do nothing`,
        [id, t.name, t.slug, daysFromEpoch(0)],
      );
      tenantIds.push(id);
    }

    const acme = tenantIds[0];

    const users = [
      { key: "recruiter-acme", tenant_id: acme, email: "recruiter@acme.com", full_name: "Riley Recruiter", role: "RECRUITER" },
      { key: "admin-acme", tenant_id: acme, email: "admin@acme.com", full_name: "Alex Admin", role: "ADMIN" },
      { key: "recruiter-brightlabs", tenant_id: tenantIds[1], email: "recruiter@brightlabs.com", full_name: "Blake Recruiter", role: "RECRUITER" },
      { key: "recruiter-novahire", tenant_id: tenantIds[2], email: "recruiter@novahire.com", full_name: "Nina Recruiter", role: "RECRUITER" },
    ];

    const userIds: string[] = [];
    for (const u of users) {
      const id = uuidV5(seedKey("user", u.key));
      await sql(
        `insert into users (id, tenant_id, email, password_hash, full_name, role, created_at)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (tenant_id, email) do update set password_hash = excluded.password_hash`,
        [id, u.tenant_id, u.email, passwordHash, u.full_name, u.role, daysFromEpoch(0, 12, 1)],
      );
      userIds.push(id);
    }

    const jobs: { id: string; tenant_id: string; title: string; skills: string[]; description: string }[] = [];
    for (let i = 0; i < 20; i++) {
      const tenant_id = i < 12 ? acme : tenantIds[1 + (i % 2)];
      const title = JOB_TITLES[i];
      const skills = SKILL_POOLS[titleSkillIndex(title, i)];
      const description = `We are hiring a ${title} to join our team. You will own delivery across ${skills.join(", ")}.
Ideal candidates bring strong communication, ownership, and production experience.`;
      const embedding = embedText(`${description} ${skills.join(" ")}`);
      const id = uuidV5(seedKey("job", i));
      await sql(
        `insert into jobs (id, tenant_id, title, description, location, status, required_skills, embedding, created_by, created_at, updated_at)
         values ($1,$2,$3,$4,$5,'OPEN',$6,$7,$8,$9,$9)
         on conflict (id) do nothing`,
        [
          id,
          tenant_id,
          title,
          description,
          i % 3 === 0 ? "Remote" : i % 3 === 1 ? "San Francisco, CA" : "New York, NY",
          skills,
          embedding,
          userIds[0],
          daysFromEpoch(1 + (i % 10), 9, i % 60),
        ],
      );
      jobs.push({ id, tenant_id, title, skills, description });

      const questions = [
        "How many years of relevant experience do you have?",
        `Describe a project where you used ${skills[0]}.`,
        "What is your earliest start date?",
        "Are you open to the listed location / remote setup?",
        "What compensation range are you targeting?",
      ];
      for (let q = 0; q < questions.length; q++) {
        const qid = uuidV5(seedKey("screening_q", i, q));
        await sql(
          `insert into screening_questions (id, tenant_id, job_id, question_order, prompt)
           values ($1,$2,$3,$4,$5)
           on conflict (id) do nothing`,
          [qid, tenant_id, id, q + 1, questions[q]],
        );
      }

      for (let s = 0; s < 6; s++) {
        const slotId = uuidV5(seedKey("slot", i, s));
        const start = daysFromEpoch(7 + s, 10 + (s % 4), 0);
        const endMs = Date.parse(start) + 45 * 60 * 1000;
        await sql(
          `insert into interview_slots (id, tenant_id, job_id, starts_at, ends_at, created_at)
           values ($1,$2,$3,$4,$5,$6)
           on conflict (id) do nothing`,
          [slotId, tenant_id, id, start, new Date(endMs).toISOString(), daysFromEpoch(2)],
        );
      }
    }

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
      const id = uuidV5(seedKey("candidate", i));
      await sql(
        `insert into candidates (id, tenant_id, email, full_name, phone, resume_text, skills, embedding, source, created_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'SEED',$9)
         on conflict (tenant_id, email) do nothing`,
        [
          id,
          tenant_id,
          email,
          name,
          `+1555${String(1000000 + i).slice(-7)}`,
          resume,
          skills,
          embedding,
          daysFromEpoch(3 + (i % 20), 8, i % 60),
        ],
      );
      candidateIds.push({ id, tenant_id, email, skills, resume, name });
    }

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
        const id = uuidV5(seedKey("application", j, k, cand.id));
        const rows = await sql<{ id: string }>(
          `insert into applications
            (id, tenant_id, job_id, candidate_id, stage, match_score, match_explanation, resume_text, screening_complete, hired_at, created_at, updated_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)
           on conflict (job_id, candidate_id) do nothing
           returning id`,
          [
            id,
            acme,
            job.id,
            cand.id,
            stage,
            score,
            explanation,
            cand.resume,
            ["SCREENED", "INTERVIEW", "HIRED"].includes(stage),
            stage === "HIRED" ? daysFromEpoch(14, 16, 0) : null,
            daysFromEpoch(5 + ((j + k) % 10), 11, (j + k) % 60),
          ],
        );
        if (rows[0]) appCount += 1;
      }
    }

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
      for (let ti = 0; ti < tenantIds.length; ti++) {
        const tenantId = tenantIds[ti];
        const id = uuidV5(seedKey("template", tenantId, t.channel, t.name));
        await sql(
          `insert into message_templates (id, tenant_id, channel, name, body)
           values ($1,$2,$3,$4,$5)
           on conflict (tenant_id, channel, name) do nothing`,
          [id, tenantId, t.channel, t.name, t.body],
        );
      }
    }

    const campaignId = uuidV5(seedKey("campaign", "spring-outreach"));
    await sql(
      `insert into campaigns (id, tenant_id, job_id, name, channel, template_body, status, created_by, created_at)
       values ($1,$2,$3,$4,'EMAIL',$5,'COMPLETED',$6,$7)
       on conflict (id) do nothing`,
      [
        campaignId,
        acme,
        acmeJobs[0]?.id ?? null,
        "Spring outreach",
        "Hi {{firstName}}, we have an exciting role that matches your background. Interested in a quick chat?",
        userIds[0],
        daysFromEpoch(6, 10, 0),
      ],
    );

    for (let i = 0; i < Math.min(12, acmeCandidates.length); i++) {
      const cand = acmeCandidates[i];
      const recipId = uuidV5(seedKey("campaign_recipient", i));
      await sql(
        `insert into campaign_recipients (id, tenant_id, campaign_id, candidate_id)
         values ($1,$2,$3,$4)
         on conflict (id) do nothing`,
        [recipId, acme, campaignId, cand.id],
      );
      const outId = uuidV5(seedKey("message_out", i));
      await sql(
        `insert into message_logs
          (id, tenant_id, campaign_id, candidate_id, channel, direction, to_address, subject, body, status, sent_at, follow_up_at, follow_up_sent, created_at)
         values ($1,$2,$3,$4,'EMAIL','OUTBOUND',$5,$6,$7,'DELIVERED',$8,$9,$10,$8)
         on conflict (id) do nothing`,
        [
          outId,
          acme,
          campaignId,
          cand.id,
          cand.email,
          "Spring outreach",
          `Hi ${cand.name}, we have an exciting role that matches your background. Interested in a quick chat?`,
          daysFromEpoch(8, 14, 0),
          daysFromEpoch(9, 14, 0),
          i % 3 === 0,
        ],
      );
      if (i % 4 === 0) {
        const inId = uuidV5(seedKey("message_in", i));
        await sql(
          `insert into message_logs
            (id, tenant_id, campaign_id, candidate_id, channel, direction, to_address, subject, body, status, sent_at, created_at)
           values ($1,$2,$3,$4,'EMAIL','INBOUND',$5,$6,$7,'REPLIED',$8,$8)
           on conflict (id) do nothing`,
          [
            inId,
            acme,
            campaignId,
            cand.id,
            "recruiter@acme.com",
            "Re: Spring outreach",
            "Yes — I'd love to learn more!",
            daysFromEpoch(9, 10, 0),
          ],
        );
      }
    }

    const analyticsId = uuidV5(seedKey("analytics", "seed.complete"));
    await sql(
      `insert into analytics_events (id, tenant_id, event_type, payload, created_at)
       values ($1,$2,'seed.complete',$3::jsonb,$4)
       on conflict (id) do nothing`,
      [
        analyticsId,
        acme,
        JSON.stringify({ jobs: jobs.length, candidates: candidateIds.length, applications: appCount }),
        daysFromEpoch(10, 12, 0),
      ],
    );

    if (useTx) await sql("commit");
    console.log(
      `Seeded ${tenants.length} tenants, ${jobs.length} jobs, ${candidateIds.length} candidates, ~${appCount} applications in ${Date.now() - started}ms (deterministic)`,
    );
  } catch (error) {
    if (useTx) await sql("rollback").catch(() => undefined);
    throw error;
  }
}

/** Used by CLI seed script; also re-exports skill helper for apply flow. */
export { extractSkills };
