import { renderTemplate } from "./crypto-secret";
import { sql } from "./db";
import { publishNotification } from "./notifications";

type EventName = "message-requested" | "message-sent" | "follow-up-due";

type BusEvent = {
  name: EventName;
  payload: Record<string, unknown>;
  at: number;
};

type Handler = (event: BusEvent) => Promise<void>;

class EventBus {
  private handlers = new Map<EventName, Handler[]>();
  private queue: BusEvent[] = [];
  private processing = false;

  on(name: EventName, handler: Handler) {
    const list = this.handlers.get(name) ?? [];
    list.push(handler);
    this.handlers.set(name, list);
  }

  emit(name: EventName, payload: Record<string, unknown>) {
    this.queue.push({ name, payload, at: Date.now() });
    void this.drain();
  }

  private async drain() {
    if (this.processing) return;
    this.processing = true;
    try {
      while (this.queue.length) {
        const event = this.queue.shift()!;
        const handlers = this.handlers.get(event.name) ?? [];
        for (const handler of handlers) {
          await handler(event);
        }
      }
    } finally {
      this.processing = false;
    }
  }
}

const g = globalThis as unknown as { hireflowBus?: EventBus; hireflowBusReady?: boolean };
export const eventBus = (g.hireflowBus ??= new EventBus());

export function ensureEventHandlers() {
  if (g.hireflowBusReady) return;
  g.hireflowBusReady = true;

  eventBus.on("message-requested", async (event) => {
    const id = String(event.payload.messageId ?? "");
    if (!id) return;
    await sql(
      `update message_logs
       set status = 'SENT', sent_at = now()
       where id = $1`,
      [id],
    );
    eventBus.emit("message-sent", { messageId: id });
  });

  eventBus.on("message-sent", async (event) => {
    const id = String(event.payload.messageId ?? "");
    if (!id) return;
    const rows = await sql<{
      tenant_id: string;
      candidate_id: string | null;
      application_id: string | null;
      channel: string;
      to_address: string;
      body: string;
    }>(
      `select tenant_id, candidate_id, application_id, channel, to_address, body
       from message_logs where id = $1`,
      [id],
    );
    const msg = rows[0];
    if (!msg) return;
    if (Math.random() < 0.35) {
      await sql(
        `insert into message_logs
          (tenant_id, candidate_id, application_id, channel, direction, to_address, subject, body, status, sent_at)
         values ($1,$2,$3,$4,'INBOUND',$5,$6,$7,'REPLIED', now())`,
        [
          msg.tenant_id,
          msg.candidate_id,
          msg.application_id,
          msg.channel,
          "recruiterinbox@hireflow.local",
          msg.channel === "EMAIL" ? "Re: Your opportunity" : null,
          "Thanks for reaching out — I'm interested. When can we talk?",
        ],
      );
      await sql(`update message_logs set status = 'DELIVERED' where id = $1`, [id]);
      await publishNotification({
        tenantId: msg.tenant_id,
        eventType: "message.replied",
        title: "Candidate replied",
        body: `Inbound ${msg.channel} reply received`,
        payload: { candidateId: msg.candidate_id, channel: msg.channel },
      });
    } else {
      await sql(`update message_logs set status = 'DELIVERED' where id = $1`, [id]);
    }
  });
}

function addressForChannel(
  channel: string,
  r: { email: string; phone: string | null; full_name: string },
): string {
  if (channel === "SMS" || channel === "WHATSAPP") return r.phone || r.email;
  return r.email;
}

export async function queueCampaignMessages(campaignId: string) {
  ensureEventHandlers();
  const campaigns = await sql<{
    id: string;
    tenant_id: string;
    channel: "SMS" | "EMAIL" | "WHATSAPP";
    template_body: string;
    name: string;
    job_id: string | null;
  }>(`select id, tenant_id, channel, template_body, name, job_id from campaigns where id = $1`, [
    campaignId,
  ]);
  const campaign = campaigns[0];
  if (!campaign) return;

  let jobTitle = "";
  let company = "";
  if (campaign.job_id) {
    const jobs = await sql<{ title: string }>(`select title from jobs where id = $1`, [
      campaign.job_id,
    ]);
    jobTitle = jobs[0]?.title ?? "";
  }
  const tenants = await sql<{ name: string }>(`select name from tenants where id = $1`, [
    campaign.tenant_id,
  ]);
  company = tenants[0]?.name ?? "";

  const recipients = await sql<{
    candidate_id: string;
    application_id: string | null;
    email: string;
    phone: string | null;
    full_name: string;
  }>(
    `select cr.candidate_id, cr.application_id, c.email, c.phone, c.full_name
     from campaign_recipients cr
     join candidates c on c.id = cr.candidate_id
     where cr.campaign_id = $1 and cr.tenant_id = $2 and c.tenant_id = $2`,
    [campaignId, campaign.tenant_id],
  );

  for (const r of recipients) {
    const firstName = r.full_name.split(/\s+/)[0] || r.full_name;
    const to = addressForChannel(campaign.channel, r);
    const body = renderTemplate(campaign.template_body, {
      firstName,
      name: r.full_name,
      jobTitle,
      company,
    });
    const inserted = await sql<{ id: string }>(
      `insert into message_logs
        (tenant_id, campaign_id, candidate_id, application_id, channel, to_address, subject, body, status, follow_up_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'QUEUED', now() + interval '4 hours')
       returning id`,
      [
        campaign.tenant_id,
        campaign.id,
        r.candidate_id,
        r.application_id,
        campaign.channel,
        to,
        campaign.channel === "EMAIL" ? campaign.name : null,
        body,
      ],
    );
    eventBus.emit("message-requested", { messageId: inserted[0].id });
  }

  await sql(`update campaigns set status = 'RUNNING' where id = $1`, [campaignId]);
}

export async function runFollowups() {
  ensureEventHandlers();
  const due = await sql<{
    id: string;
    tenant_id: string;
    channel: string;
    to_address: string;
    body: string;
    candidate_id: string | null;
    application_id: string | null;
    campaign_id: string | null;
  }>(
    `select id, tenant_id, channel, to_address, body, candidate_id, application_id, campaign_id
     from message_logs
     where follow_up_sent = false
       and follow_up_at is not null
       and follow_up_at <= now()
       and direction = 'OUTBOUND'
       and status in ('SENT', 'DELIVERED')`,
  );

  for (const msg of due) {
    const inserted = await sql<{ id: string }>(
      `insert into message_logs
        (tenant_id, campaign_id, candidate_id, application_id, channel, to_address, subject, body, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'QUEUED')
       returning id`,
      [
        msg.tenant_id,
        msg.campaign_id,
        msg.candidate_id,
        msg.application_id,
        msg.channel,
        msg.to_address,
        msg.channel === "EMAIL" ? "Follow-up" : null,
        `Following up: ${msg.body.slice(0, 180)}`,
      ],
    );
    await sql(`update message_logs set follow_up_sent = true where id = $1`, [msg.id]);
    eventBus.emit("message-requested", { messageId: inserted[0].id });
  }

  return { processed: due.length };
}
