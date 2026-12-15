import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { queueCampaignMessages } from "@/lib/event-bus";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const rows = await sql(
      `select c.*,
              (select count(*) from campaign_recipients r where r.campaign_id = c.id) as recipient_count,
              (select count(*) from message_logs m where m.campaign_id = c.id) as message_count
       from campaigns c
       where c.tenant_id = $1
       order by c.created_at desc`,
      [user.tenant_id],
    );
    return json(rows);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name ?? body.title ?? "Outreach campaign").trim();
    const channel = String(body.channel ?? "EMAIL").toUpperCase();
    let templateBody = String(
      body.templateBody ?? body.template_body ?? body.template ?? "",
    ).trim();
    const jobId = body.jobId ? String(body.jobId) : null;
    const templateId = body.templateId ? String(body.templateId) : null;
    const candidateIds: string[] = Array.isArray(body.candidateIds)
      ? body.candidateIds.map(String)
      : [];
    if (!["SMS", "EMAIL", "WHATSAPP"].includes(channel)) {
      return error("channel must be SMS, EMAIL, or WHATSAPP");
    }
    if (templateId) {
      const t = await sql<{ body: string; channel: string }>(
        `select body, channel from message_templates where id = $1 and tenant_id = $2`,
        [templateId, user.tenant_id],
      );
      if (!t[0]) return error("Template not found", 404);
      templateBody = t[0].body;
    }
    if (!templateBody) return error("templateBody (or templateId) required");
    if (candidateIds.length === 0) return error("Select at least one candidate");

    const owned = await sql<{ id: string }>(
      `select id from candidates where tenant_id = $1 and id = any($2::uuid[])`,
      [user.tenant_id, candidateIds],
    );
    if (!owned.length) return error("No candidates found in your tenant");

    const rows = await sql<{ id: string }>(
      `insert into campaigns (tenant_id, job_id, name, channel, template_body, status, created_by, template_id)
       values ($1,$2,$3,$4,$5,'DRAFT',$6,$7) returning id`,
      [user.tenant_id, jobId, name, channel, templateBody, user.id, templateId],
    );
    const campaignId = rows[0].id;

    for (const candidateId of owned.map((o) => o.id)) {
      const app = jobId
        ? await sql<{ id: string }>(
            `select id from applications where job_id = $1 and candidate_id = $2 and tenant_id = $3 limit 1`,
            [jobId, candidateId, user.tenant_id],
          )
        : [];
      await sql(
        `insert into campaign_recipients (tenant_id, campaign_id, candidate_id, application_id)
         values ($1,$2,$3,$4)
         on conflict (campaign_id, candidate_id) do nothing`,
        [user.tenant_id, campaignId, candidateId, app[0]?.id ?? null],
      );
    }

    if (body.sendImmediately !== false) {
      await queueCampaignMessages(campaignId);
      await sql(`update campaigns set status = 'COMPLETED' where id = $1`, [campaignId]);
    }

    const created = await sql(`select * from campaigns where id = $1`, [campaignId]);
    return json(created[0], 201);
  });
}
