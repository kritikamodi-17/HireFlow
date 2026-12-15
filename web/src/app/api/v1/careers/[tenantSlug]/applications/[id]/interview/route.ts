import { NextRequest } from "next/server";
import { error, json, withPublic } from "@/lib/api";
import { sql } from "@/lib/db";
import { publishNotification } from "@/lib/notifications";

type Ctx = { params: Promise<{ tenantSlug: string; id: string }> };

function tokenFrom(req: NextRequest, body?: { token?: string }) {
  return (
    req.nextUrl.searchParams.get("token") ||
    req.headers.get("x-application-token") ||
    body?.token ||
    null
  );
}

async function loadApp(tenantSlug: string, id: string, token: string | null) {
  const tenants = await sql<{ id: string }>(`select id from tenants where slug = $1`, [tenantSlug]);
  if (!tenants[0] || !token) return null;
  const apps = await sql<{
    id: string;
    job_id: string;
    tenant_id: string;
    interview_slot: string | null;
    candidate_id: string;
  }>(
    `select id, job_id, tenant_id, interview_slot, candidate_id
     from applications where id = $1 and tenant_id = $2 and access_token = $3`,
    [id, tenants[0].id, token],
  );
  return apps[0] ?? null;
}

export async function GET(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const app = await loadApp(tenantSlug, id, tokenFrom(req));
    if (!app) return error("Not found or invalid access token", 404);
    const slots = await sql(
      `select id, starts_at, ends_at, is_booked
       from interview_slots
       where job_id = $1 and tenant_id = $2 and (is_booked = false or application_id = $3)
       order by starts_at`,
      [app.job_id, app.tenant_id, app.id],
    );
    return json({ application: { id: app.id, job_id: app.job_id, interview_slot: app.interview_slot }, slots });
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return withPublic(req, async () => {
    const { tenantSlug, id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const slotId = String(body.slotId ?? "");
    if (!slotId) return error("slotId required");
    const app = await loadApp(tenantSlug, id, tokenFrom(req, body));
    if (!app) return error("Not found or invalid access token", 404);

    const slots = await sql<{ id: string; starts_at: string; is_booked: boolean }>(
      `select id, starts_at, is_booked from interview_slots
       where id = $1 and job_id = $2 and tenant_id = $3`,
      [slotId, app.job_id, app.tenant_id],
    );
    if (!slots[0]) return error("Slot not found", 404);
    if (slots[0].is_booked) return error("Slot already booked", 409);

    await sql(
      `update interview_slots set is_booked = true, application_id = $2 where id = $1 and is_booked = false`,
      [slotId, app.id],
    );
    const booked = await sql<{ id: string }>(
      `select id from interview_slots where id = $1 and application_id = $2 and is_booked = true`,
      [slotId, app.id],
    );
    if (!booked[0]) return error("Slot already booked", 409);

    await sql(
      `update applications
       set interview_slot = $2, stage = 'INTERVIEW', updated_at = now()
       where id = $1`,
      [app.id, slots[0].starts_at],
    );

    const cand = await sql<{ full_name: string }>(`select full_name from candidates where id = $1`, [
      app.candidate_id,
    ]);
    await publishNotification({
      tenantId: app.tenant_id,
      eventType: "interview.booked",
      title: `Interview booked: ${cand[0]?.full_name ?? "candidate"}`,
      body: `Slot ${slots[0].starts_at}`,
      payload: { applicationId: app.id, slotId, startsAt: slots[0].starts_at },
    });

    return json({ ok: true, startsAt: slots[0].starts_at });
  });
}
