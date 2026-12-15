import { NextRequest } from "next/server";
import { COOKIE, findUserByEmail, signToken, verifyPassword } from "@/lib/auth";
import { ensureReady } from "@/lib/db";
import { error, json } from "@/lib/api";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  await ensureReady();
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "");
  const password = String(body.password ?? "");
  if (!email || !password) return error("Email and password required");

  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return error("Invalid credentials", 401);
  }

  const authUser = {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
  };
  const token = await signToken(authUser);
  const res = json({ token, user: authUser });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
