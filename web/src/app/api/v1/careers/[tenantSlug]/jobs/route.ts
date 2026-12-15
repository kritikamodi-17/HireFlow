import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";

type Ctx = { params: Promise<{ tenantSlug: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug } = await ctx.params;
    const tenants = await sql<{ id: string; name: string; slug: string }>(
      `select id, name, slug from tenants where slug = $1`,
      [tenantSlug],
    );
    if (!tenants[0]) return error("Tenant not found", 404);
    const jobs = await sql(
      `select id, title, location, description, required_skills, created_at
       from jobs
       where tenant_id = $1 and status = 'OPEN'
       order by created_at desc`,
      [tenants[0].id],
    );
    return json({ tenant: tenants[0], jobs });
  });
}
