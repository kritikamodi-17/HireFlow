import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const channel = req.nextUrl.searchParams.get("channel");
    const rows = channel
      ? await sql(
          `select * from message_templates where tenant_id = $1 and channel = $2 order by channel, name`,
          [user.tenant_id, channel.toUpperCase()],
        )
      : await sql(
          `select * from message_templates where tenant_id = $1 order by channel, name`,
          [user.tenant_id],
        );
    return json(rows);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const body = await req.json().catch(() => ({}));
    const channel = String(body.channel ?? "").toUpperCase();
    const name = String(body.name ?? "").trim();
    const templateBody = String(body.body ?? body.templateBody ?? "").trim();
    if (!["SMS", "EMAIL", "WHATSAPP"].includes(channel)) return error("Invalid channel");
    if (!name || !templateBody) return error("name and body required");
    const rows = await sql(
      `insert into message_templates (tenant_id, channel, name, body)
       values ($1,$2,$3,$4)
       on conflict (tenant_id, channel, name) do update set body = excluded.body
       returning *`,
      [user.tenant_id, channel, name, templateBody],
    );
    return json(rows[0], 201);
  });
}
