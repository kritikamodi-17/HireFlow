import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";

type Ctx = { params: Promise<{ tenantSlug: string; id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const tenants = await sql<{ id: string }>(`select id from tenants where slug = $1`, [tenantSlug]);
    if (!tenants[0]) return error("Not found", 404);
    const apps = await sql<{ id: string; job_id: string; interview_slot: string | null }>(
      `select id, job_id, interview_slot from applications where id = $1 and tenant_id = $2`,
      [id, tenants[0].id],
    );
    if (!apps[0]) return error("Not found", 404);
    const slots = await sql(
      `select id, starts_at, ends_at, is_booked
       from interview_slots
       where job_id = $1 and tenant_id = $2 and (is_booked = false or application_id = $3)
       order by starts_at`,
      [apps[0].job_id, tenants[0].id, apps[0].id],
    );
    return json({ application: apps[0], slots });
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const slotId = String(body.slotId ?? "");
    if (!slotId) return error("slotId required");

    const tenants = await sql<{ id: string }>(`select id from tenants where slug = $1`, [tenantSlug]);
    if (!tenants[0]) return error("Not found", 404);
    const apps = await sql<{ id: string; job_id: string }>(
      `select id, job_id from applications where id = $1 and tenant_id = $2`,
      [id, tenants[0].id],
    );
    if (!apps[0]) return error("Not found", 404);

    const slots = await sql<{ id: string; starts_at: string; is_booked: boolean }>(
      `select id, starts_at, is_booked from interview_slots
       where id = $1 and job_id = $2 and tenant_id = $3`,
      [slotId, apps[0].job_id, tenants[0].id],
    );
    if (!slots[0]) return error("Slot not found", 404);
    if (slots[0].is_booked) return error("Slot already booked", 409);

    await sql(
      `update interview_slots set is_booked = true, application_id = $2 where id = $1`,
      [slotId, apps[0].id],
    );
    await sql(
      `update applications
       set interview_slot = $2, stage = 'INTERVIEW', updated_at = now()
       where id = $1`,
      [apps[0].id, slots[0].starts_at],
    );

    return json({ ok: true, startsAt: slots[0].starts_at });
  });
}
