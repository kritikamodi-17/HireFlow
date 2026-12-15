import assert from "node:assert/strict";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

function uuidV5(name, namespace = "6ba7b810-9dad-11d1-80b4-00c04fd430c8") {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = createHash("sha1").update(Buffer.concat([ns, Buffer.from(name, "utf8")])).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const acmeA = uuidV5("tenant:acme");
const acmeB = uuidV5("tenant:acme");
assert.equal(acmeA, acmeB);
assert.match(acmeA, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

function renderTemplate(body, vars) {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const v = vars[key];
    return v == null ? "" : String(v);
  });
}

function hmacSha256Hex(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function verifyHmacSha256(secret, payload, signatureHex) {
  const expected = Buffer.from(hmacSha256Hex(secret, payload), "hex");
  const got = Buffer.from(signatureHex.replace(/^sha256=/i, ""), "hex");
  if (expected.length !== got.length) return false;
  return timingSafeEqual(expected, got);
}

const rendered = renderTemplate("Hi {{firstName}} — {{jobTitle}} at {{company}}", {
  firstName: "Priya",
  jobTitle: "Platform Engineer",
  company: "Acme",
});
assert.equal(rendered, "Hi Priya — Platform Engineer at Acme");

const payload = JSON.stringify({ event: "application.stage_changed", stage: "INTERVIEW" });
const secret = "test-secret";
const sig = `sha256=${hmacSha256Hex(secret, payload)}`;
assert.equal(verifyHmacSha256(secret, payload, sig), true);
assert.equal(verifyHmacSha256(secret, payload, "sha256=deadbeef"), false);

console.log("unit-tests: ok (uuid v5 + template render + HMAC)");
