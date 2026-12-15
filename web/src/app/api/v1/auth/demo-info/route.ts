import { json, withPublic } from "@/lib/api";
import { getDemoPassword } from "@/lib/crypto-secret";
import { isEphemeralDemo } from "@/lib/database-url";
import { NextRequest } from "next/server";

export const maxDuration = 60;

/** Returns seeded demo login hints after seed. Password is generated at runtime (not shipped in source). */
export async function GET(req: NextRequest) {
  return withPublic(req, async () => {
    const password = await getDemoPassword();
    const ephemeral = isEphemeralDemo();
    return json({
      accounts: [
        { email: "recruiter@acme.com", role: "RECRUITER", tenant: "Acme" },
        { email: "admin@acme.com", role: "ADMIN", tenant: "Acme" },
      ],
      password,
      ephemeral,
      note: ephemeral
        ? "Ephemeral PGlite demo — sample data is deterministic across instances; writes may reset."
        : "Demo password is generated per environment and stored in app settings.",
    });
  });
}
