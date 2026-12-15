import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { embedText } from "@/lib/matching";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const rows = await sql(`select * from jobs where id = $1 and tenant_id = $2`, [
      id,
      user.tenant_id,
    ]);
    if (!rows[0]) return error("Not found", 404);
    return json(rows[0]);
  });
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const existing = await sql<{ id: string }>(
      `select id from jobs where id = $1 and tenant_id = $2`,
      [id, user.tenant_id],
    );
    if (!existing[0]) return error("Not found", 404);

    const title = body.title != null ? String(body.title) : null;
    const description = body.description != null ? String(body.description) : null;
    const location = body.location != null ? String(body.location) : null;
    const status = body.status != null ? String(body.status) : null;
    const requiredSkills = Array.isArray(body.requiredSkills)
      ? body.requiredSkills.map(String)
      : null;
    const embedding =
      description != null || requiredSkills != null
        ? embedText(
            `${description ?? ""} ${(requiredSkills ?? []).join(" ")}`,
          )
        : null;

    const rows = await sql(
      `update jobs set
         title = coalesce($3, title),
         description = coalesce($4, description),
         location = coalesce($5, location),
         status = coalesce($6, status),
         required_skills = coalesce($7, required_skills),
         embedding = coalesce($8, embedding),
         updated_at = now()
       where id = $1 and tenant_id = $2
       returning *`,
      [id, user.tenant_id, title, description, location, status, requiredSkills, embedding],
    );
    return json(rows[0]);
  });
}
