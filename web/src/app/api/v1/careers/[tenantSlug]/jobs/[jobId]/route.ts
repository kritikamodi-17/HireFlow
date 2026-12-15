import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";

type Ctx = { params: Promise<{ tenantSlug: string; jobId: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, jobId } = await ctx.params;
    const tenants = await sql<{ id: string; name: string; slug: string }>(
      `select id, name, slug from tenants where slug = $1`,
      [tenantSlug],
    );
    if (!tenants[0]) return error("Tenant not found", 404);
    const jobs = await sql(
      `select id, title, location, description, required_skills, created_at
       from jobs where id = $1 and tenant_id = $2 and status = 'OPEN'`,
      [jobId, tenants[0].id],
    );
    if (!jobs[0]) return error("Job not found", 404);
    return json({ tenant: tenants[0], job: jobs[0] });
  });
}
