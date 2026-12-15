import { NextRequest } from "next/server";
import { json, withPublic } from "@/lib/api";
import { runFollowups } from "@/lib/event-bus";

export async function POST(req: NextRequest) {
  return withPublic(req, async () => {
    const result = await runFollowups();
    return json(result);
  });
}
