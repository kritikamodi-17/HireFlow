import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const rows = await sql(
      `select m.*, c.full_name as candidate_name, camp.name as campaign_name
       from message_logs m
       left join candidates c on c.id = m.candidate_id
       left join campaigns camp on camp.id = m.campaign_id
       where m.tenant_id = $1
       order by m.created_at desc
       limit 200`,
      [user.tenant_id],
    );
    return json(rows);
  });
}
