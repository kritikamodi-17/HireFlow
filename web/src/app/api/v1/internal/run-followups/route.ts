import { NextRequest } from "next/server";
import { json, withAuth } from "@/lib/api";
import { runFollowups } from "@/lib/event-bus";

export async function POST(req: NextRequest) {
  return withAuth(req, async () => {
    const result = await runFollowups();
    return json(result);
  });
}
