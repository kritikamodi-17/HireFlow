import { json, withPublic } from "@/lib/api";
import { getDemoPassword } from "@/lib/crypto-secret";
import { NextRequest } from "next/server";

export const maxDuration = 60;

/** Returns seeded demo login hints after seed. Password is generated at runtime (not shipped in source). */
export async function GET(req: NextRequest) {
  return withPublic(req, async () => {
    const password = await getDemoPassword();
    return json({
      accounts: [
        { email: "recruiter@acme.com", role: "RECRUITER", tenant: "Acme" },
        { email: "admin@acme.com", role: "ADMIN", tenant: "Acme" },
      ],
      password,
      note: "Demo password is generated per environment and stored in app settings.",
    });
  });
}
