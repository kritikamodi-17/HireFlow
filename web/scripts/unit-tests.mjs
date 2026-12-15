import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";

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

console.log("unit-tests: ok (template render + HMAC)");
