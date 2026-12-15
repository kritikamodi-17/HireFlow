import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

/** DNS namespace UUID — HireFlow seed v5 namespace (fixed). */
export const HIREFLOW_UUID_NS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

/** Fixed anchor for relative seed timestamps (UTC). */
export const SEED_EPOCH_MS = Date.UTC(2026, 0, 15, 12, 0, 0);

/** Default demo password when HIREFLOW_DEMO_PASSWORD is unset in ephemeral mode. */
export const EPHEMERAL_DEMO_PASSWORD = "HireFlow-Demo!";

/** Default JWT material when HIREFLOW_JWT_SECRET is unset in ephemeral mode. */
export const EPHEMERAL_JWT_SECRET = "hireflow-ephemeral-jwt-secret-v1-do-not-use-for-prod";

const BCRYPT_ALPHABET = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** RFC 4122 UUID v5 from a namespace UUID + name. */
export function uuidV5(name: string, namespace: string = HIREFLOW_UUID_NS): string {
  const ns = uuidToBytes(namespace);
  const hash = createHash("sha1")
    .update(Buffer.concat([ns, Buffer.from(name, "utf8")]))
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant
  const b = hash.subarray(0, 16);
  const hex = b.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function uuidToBytes(uuid: string): Buffer {
  const hex = uuid.replace(/-/g, "");
  if (hex.length !== 32) throw new Error(`Invalid UUID namespace: ${uuid}`);
  return Buffer.from(hex, "hex");
}

/** Mulberry32 — tiny seeded PRNG for any non-UUID randomness. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedKey(...parts: Array<string | number>): string {
  return parts.join(":");
}

export function daysFromEpoch(days: number, hour = 12, minute = 0): string {
  const d = new Date(SEED_EPOCH_MS + days * 86_400_000);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

/** Deterministic bcrypt hash (same password → same hash across instances). */
export function hashPasswordDeterministic(password: string, saltSeed = "hireflow-demo-v1"): string {
  const digest = createHash("sha256").update(saltSeed).update("\0").update(password).digest();
  let saltBody = "";
  for (let i = 0; i < 22; i++) {
    saltBody += BCRYPT_ALPHABET[digest[i] % BCRYPT_ALPHABET.length];
  }
  // Cost 4 keeps ephemeral cold-start seed fast on Hobby.
  const salt = `$2a$04$${saltBody}`;
  return bcrypt.hashSync(password, salt);
}
