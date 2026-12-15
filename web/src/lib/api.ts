import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireUser, AuthUser } from "./auth";
import { ensureSeeded } from "./db";
import { ensureEventHandlers } from "./event-bus";
import { rateLimit } from "./rate-limit";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function withAuth(
  req: NextRequest,
  handler: (user: AuthUser, req: NextRequest) => Promise<NextResponse>,
) {
  try {
    await ensureSeeded();
    ensureEventHandlers();
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const limited = rateLimit(`api:${ip}`, 120, 60_000);
    if (!limited.ok) return error("Rate limit exceeded", 429);
    const user = await requireUser(req);
    return await handler(user, req);
  } catch (e) {
    if (e instanceof AuthError) return error(e.message, 401);
    console.error(e);
    return error(e instanceof Error ? e.message : "Server error", 500);
  }
}

export async function withPublic(
  req: NextRequest,
  handler: (req: NextRequest) => Promise<NextResponse>,
) {
  try {
    await ensureSeeded();
    ensureEventHandlers();
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const limited = rateLimit(`public:${ip}`, 180, 60_000);
    if (!limited.ok) return error("Rate limit exceeded", 429);
    return await handler(req);
  } catch (e) {
    console.error(e);
    return error(e instanceof Error ? e.message : "Server error", 500);
  }
}
