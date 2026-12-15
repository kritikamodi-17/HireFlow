import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => json({ user }));
}
