import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { queueCampaignMessages } from "@/lib/event-bus";
import { sql } from "@/lib/db";
import { findRediscoveryMatches } from "@/lib/rediscovery";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const jobs = await sql<{
      id: string;
      description: string;
      required_skills: string[];
      embedding: number[];
      title: string;
    }>(`select id, description, required_skills, embedding, title from jobs where id = $1 and tenant_id = $2`, [
      id,
      user.tenant_id,
    ]);
    if (!jobs[0]) return error("Not found", 404);
    const matches = await findRediscoveryMatches(user.tenant_id, jobs[0], 25);
    return json({ jobId: id, matches });
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const candidateIds: string[] = Array.isArray(body.candidateIds)
      ? body.candidateIds.map(String)
      : [];
    const channel = String(body.channel ?? "WHATSAPP").toUpperCase();
    if (!["SMS", "EMAIL", "WHATSAPP"].includes(channel)) return error("Invalid channel");
    if (!candidateIds.length) return error("candidateIds required");

    const job = await sql<{ id: string; title: string }>(
      `select id, title from jobs where id = $1 and tenant_id = $2`,
      [id, user.tenant_id],
    );
    if (!job[0]) return error("Not found", 404);

    let templateBody = String(body.templateBody ?? body.template ?? "").trim();
    if (!templateBody) {
      const templates = await sql<{ body: string }>(
        `select body from message_templates
         where tenant_id = $1 and channel = $2
         order by created_at limit 1`,
        [user.tenant_id, channel],
      );
      templateBody =
        templates[0]?.body ||
        "Hi {{firstName}}, {{company}} has a new {{jobTitle}} role that matches your background. Interested?";
    }

    // Tenant-scope candidates only
    const valid = await sql<{ id: string }>(
      `select id from candidates where tenant_id = $1 and id = any($2::uuid[])`,
      [user.tenant_id, candidateIds],
    );
    if (!valid.length) return error("No valid candidates in tenant");

    const camp = await sql<{ id: string }>(
      `insert into campaigns (tenant_id, job_id, name, channel, template_body, status, created_by)
       values ($1,$2,$3,$4,$5,'DRAFT',$6) returning id`,
      [
        user.tenant_id,
        id,
        body.name || `Rediscovery: ${job[0].title}`,
        channel,
        templateBody,
        user.id,
      ],
    );

    for (const c of valid) {
      await sql(
        `insert into campaign_recipients (tenant_id, campaign_id, candidate_id)
         values ($1,$2,$3) on conflict do nothing`,
        [user.tenant_id, camp[0].id, c.id],
      );
    }

    await queueCampaignMessages(camp[0].id);
    await sql(`update campaigns set status = 'COMPLETED' where id = $1`, [camp[0].id]);
    return json({ campaignId: camp[0].id, recipients: valid.length }, 201);
  });
}
