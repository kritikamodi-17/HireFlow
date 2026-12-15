import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 300);
    const rows = q
      ? await sql(
          `select id, full_name, email, phone, skills, created_at
           from candidates
           where tenant_id = $1
             and (full_name ilike $2 or email ilike $2)
           order by created_at desc
           limit $3`,
          [user.tenant_id, `%${q}%`, limit],
        )
      : await sql(
          `select id, full_name, email, phone, skills, created_at
           from candidates
           where tenant_id = $1
           order by created_at desc
           limit $2`,
          [user.tenant_id, limit],
        );
    return json(rows);
  });
}
