import { createHash, randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { hasManagedPostgres } from "./database-url";
import { EPHEMERAL_DEMO_PASSWORD, EPHEMERAL_JWT_SECRET } from "./deterministic";
import { sql } from "./db";

/** Runtime signing material persisted in app_settings — never a shipped literal. */
export async function getOrCreateSetting(key: string, factory: () => string): Promise<string> {
  const existing = await sql<{ value: string }>(
    `select value from app_settings where key = $1`,
    [key],
  );
  if (existing[0]?.value) return existing[0].value;
  const value = factory();
  await sql(
    `insert into app_settings (key, value) values ($1,$2)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, value],
  );
  return value;
}

export async function getJwtSecretBytes(): Promise<Uint8Array> {
  const fromEnv =
    process.env.HIREFLOW_JWT_SECRET?.trim() || process.env.JWT_SECRET?.trim() || "";
  if (fromEnv.length >= 16) {
    // Env always wins — never fall through to a per-instance generated secret.
    return new TextEncoder().encode(fromEnv);
  }
  // Ephemeral /tmp PGlite demos: shared constant so every serverless isolate verifies the same JWTs.
  if (!hasManagedPostgres()) {
    return new TextEncoder().encode(EPHEMERAL_JWT_SECRET);
  }
  const secret = await getOrCreateSetting("jwt_signing_key", () => randomBytes(32).toString("hex"));
  return new TextEncoder().encode(secret);
}

export async function getDemoPassword(): Promise<string> {
  const fromEnv = process.env.HIREFLOW_DEMO_PASSWORD?.trim() || "";
  if (fromEnv.length >= 8) {
    // Env wins: keep DB aligned so seed and login share the same hash.
    await sql(
      `insert into app_settings (key, value) values ($1,$2)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      ["demo_password", fromEnv],
    );
    return fromEnv;
  }
  if (!hasManagedPostgres()) {
    await sql(
      `insert into app_settings (key, value) values ($1,$2)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      ["demo_password", EPHEMERAL_DEMO_PASSWORD],
    );
    return EPHEMERAL_DEMO_PASSWORD;
  }
  return getOrCreateSetting("demo_password", () => {
    return `HF-${randomBytes(9).toString("base64url")}`;
  });
}

export function renderTemplate(
  body: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v == null ? "" : String(v);
  });
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyHmacSha256(secret: string, payload: string, signatureHex: string): boolean {
  const expected = Buffer.from(hmacSha256Hex(secret, payload), "hex");
  const got = Buffer.from(signatureHex.replace(/^sha256=/i, ""), "hex");
  if (expected.length !== got.length) return false;
  return timingSafeEqual(expected, got);
}

export function newAccessToken(): string {
  return randomBytes(24).toString("base64url");
}

export function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}
