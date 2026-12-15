import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const [openJobs, candidates, applications, outbound, replied, funnel, hired] = await Promise.all([
      sql<{ c: string }>(
        `select count(*)::text as c from jobs where tenant_id = $1 and status = 'OPEN'`,
        [user.tenant_id],
      ),
      sql<{ c: string }>(
        `select count(*)::text as c from candidates where tenant_id = $1`,
        [user.tenant_id],
      ),
      sql<{ c: string }>(
        `select count(*)::text as c from applications where tenant_id = $1`,
        [user.tenant_id],
      ),
      sql<{ c: string }>(
        `select count(*)::text as c from message_logs where tenant_id = $1 and direction = 'OUTBOUND'`,
        [user.tenant_id],
      ),
      sql<{ c: string }>(
        `select count(*)::text as c from message_logs where tenant_id = $1 and direction = 'INBOUND'`,
        [user.tenant_id],
      ),
      sql<{ stage: string; c: string }>(
        `select stage, count(*)::text as c from applications where tenant_id = $1 group by stage`,
        [user.tenant_id],
      ),
      sql<{ avg_days: string | null }>(
        `select avg(extract(epoch from (hired_at - created_at)) / 86400.0)::text as avg_days
         from applications
         where tenant_id = $1 and stage = 'HIRED' and hired_at is not null`,
        [user.tenant_id],
      ),
    ]);

    const out = Number(outbound[0]?.c ?? 0);
    const inn = Number(replied[0]?.c ?? 0);
    return json({
      openJobs: Number(openJobs[0]?.c ?? 0),
      candidates: Number(candidates[0]?.c ?? 0),
      applications: Number(applications[0]?.c ?? 0),
      responseRate: out === 0 ? 0 : inn / out,
      timeToHireDays: hired[0]?.avg_days ? Number(Number(hired[0].avg_days).toFixed(1)) : null,
      funnel: funnel.map((f) => ({ stage: f.stage, count: Number(f.c) })),
    });
  });
}
