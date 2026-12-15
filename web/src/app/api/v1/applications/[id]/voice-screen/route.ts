import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { runVoiceScreen } from "@/lib/voice-screen";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const owned = await sql(`select id from applications where id = $1 and tenant_id = $2`, [
      id,
      user.tenant_id,
    ]);
    if (!owned[0]) return error("Not found", 404);
    const result = await runVoiceScreen(id, user.tenant_id);
    return json(result, 201);
  });
}

export async function GET(req: NextRequest, ctx: Ctx) {
  return withAuth(req, async (user) => {
    const { id } = await ctx.params;
    const rows = await sql(
      `select id, voice_transcript, voice_score, voice_completed_at, stage
       from applications where id = $1 and tenant_id = $2`,
      [id, user.tenant_id],
    );
    if (!rows[0]) return error("Not found", 404);
    return json(rows[0]);
  });
}
