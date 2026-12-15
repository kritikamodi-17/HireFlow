import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { processWebhookDeliveries } from "@/lib/webhooks";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const rows = await sql(
      `select id, url, events, active, created_at,
              (select count(*) from webhook_deliveries d where d.subscription_id = webhook_subscriptions.id) as delivery_count
       from webhook_subscriptions
       where tenant_id = $1
       order by created_at desc`,
      [user.tenant_id],
    );
    return json(rows);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const body = await req.json().catch(() => ({}));
    const url = String(body.url ?? "").trim();
    if (!url) return error("url required");
    const events: string[] = Array.isArray(body.events)
      ? body.events.map(String)
      : ["application.stage_changed"];
    const secret = String(body.secret ?? randomBytes(16).toString("hex"));
    const rows = await sql(
      `insert into webhook_subscriptions (tenant_id, url, secret, events, active)
       values ($1,$2,$3,$4,true)
       returning id, url, events, active, created_at, secret`,
      [user.tenant_id, url, secret, events],
    );
    return json(rows[0], 201);
  });
}

export async function PUT(req: NextRequest) {
  return withAuth(req, async () => {
    const result = await processWebhookDeliveries(50);
    return json(result);
  });
}
