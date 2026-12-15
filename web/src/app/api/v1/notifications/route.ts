import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? 50), 100);
    const rows = await sql(
      `select id, event_type, title, body, payload, read_at, created_at
       from notifications
       where tenant_id = $1
       order by created_at desc
       limit $2`,
      [user.tenant_id, limit],
    );
    return json(rows);
  });
}
