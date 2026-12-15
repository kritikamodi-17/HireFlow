import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const rows = await sql(
      `select m.*, c.full_name as candidate_name
       from message_logs m
       left join candidates c on c.id = m.candidate_id
       where m.campaign_id = $1 and m.tenant_id = $2
       order by m.created_at desc`,
      [id, user.tenant_id],
    );
    return json(rows);
  });
}
