import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getJwtSecretBytes } from "./crypto-secret";
import { sql, ensureSeeded } from "./db";

const COOKIE = "hireflow_token";

export type AuthUser = {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  role: "RECRUITER" | "ADMIN";
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signToken(user: AuthUser): Promise<string> {
  const secret = await getJwtSecretBytes();
  return new SignJWT({
    sub: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    const secret = await getJwtSecretBytes();
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub || !payload.tenant_id || !payload.email) return null;
    return {
      id: String(payload.sub),
      tenant_id: String(payload.tenant_id),
      email: String(payload.email),
      full_name: String(payload.full_name ?? ""),
      role: (payload.role as AuthUser["role"]) ?? "RECRUITER",
    };
  } catch {
    return null;
  }
}

export async function getUserFromRequest(req: NextRequest): Promise<AuthUser | null> {
  await ensureSeeded();
  const header = req.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(COOKIE)?.value ?? null;
  const token = bearer || cookieToken;
  if (!token) return null;
  return verifyToken(token);
}

export async function requireUser(req: NextRequest): Promise<AuthUser> {
  const user = await getUserFromRequest(req);
  if (!user) throw new AuthError("Unauthorized");
  return user;
}

export class AuthError extends Error {
  status = 401;
  constructor(message: string) {
    super(message);
  }
}

export async function findUserByEmail(
  email: string,
): Promise<(AuthUser & { password_hash: string }) | null> {
  const rows = await sql<AuthUser & { password_hash: string }>(
    `select id, tenant_id, email, full_name, role, password_hash from users where lower(email) = lower($1) limit 1`,
    [email],
  );
  return rows[0] ?? null;
}

export { COOKIE };
