import { hmacSha256Hex } from "./crypto-secret";
import { sql } from "./db";

export async function enqueueStageChangeWebhooks(input: {
  tenantId: string;
  applicationId: string;
  jobId: string;
  stage: string;
  previousStage?: string;
}) {
  const subs = await sql<{ id: string; secret: string; url: string; events: string[] }>(
    `select id, secret, url, events from webhook_subscriptions
     where tenant_id = $1 and active = true`,
    [input.tenantId],
  );
  const eventType = "application.stage_changed";
  const payloadObj = {
    event: eventType,
    applicationId: input.applicationId,
    jobId: input.jobId,
    stage: input.stage,
    previousStage: input.previousStage ?? null,
    at: new Date().toISOString(),
  };
  const payload = JSON.stringify(payloadObj);

  for (const sub of subs) {
    const events = Array.isArray(sub.events) ? sub.events : [];
    if (events.length && !events.includes(eventType) && !events.includes("*")) continue;
    const signature = `sha256=${hmacSha256Hex(sub.secret, payload)}`;
    await sql(
      `insert into webhook_deliveries
        (tenant_id, subscription_id, event_type, payload, signature, status, attempts, next_attempt_at)
       values ($1,$2,$3,$4::jsonb,$5,'PENDING',0, now())`,
      [input.tenantId, sub.id, eventType, payload, signature],
    );
  }
}

/** Process pending deliveries. Mock HTTP: log success unless URL contains "fail". Retries up to 3. */
export async function processWebhookDeliveries(limit = 20) {
  const due = await sql<{
    id: string;
    subscription_id: string;
    payload: unknown;
    signature: string;
    attempts: number;
    url: string;
    secret: string;
  }>(
    `select d.id, d.subscription_id, d.payload, d.signature, d.attempts, s.url, s.secret
     from webhook_deliveries d
     join webhook_subscriptions s on s.id = d.subscription_id
     where d.status = 'PENDING' and d.next_attempt_at <= now()
     order by d.next_attempt_at
     limit $1`,
    [limit],
  );

  let processed = 0;
  for (const d of due) {
    processed += 1;
    const attempts = Number(d.attempts) + 1;
    const body = typeof d.payload === "string" ? d.payload : JSON.stringify(d.payload);
    const ok = !String(d.url).includes("fail");
    // Simulated outbound delivery (never calls real HTTP hosts in demo)
    if (ok) {
      await sql(
        `update webhook_deliveries
         set status = 'SUCCESS', attempts = $2, delivered_at = now(), last_error = null
         where id = $1`,
        [d.id, attempts],
      );
    } else if (attempts >= 3) {
      await sql(
        `update webhook_deliveries
         set status = 'FAILED', attempts = $2, last_error = $3
         where id = $1`,
        [d.id, attempts, "Mock delivery failed after retries"],
      );
    } else {
      const backoffMin = Math.pow(2, attempts); // 2, 4, 8 minutes simulated as seconds in demo
      await sql(
        `update webhook_deliveries
         set attempts = $2,
             next_attempt_at = now() + ($3 || ' seconds')::interval,
             last_error = $4
         where id = $1`,
        [d.id, attempts, String(backoffMin), "Mock delivery failed; will retry"],
      );
    }
    void body;
    void d.signature;
  }
  return { processed };
}
