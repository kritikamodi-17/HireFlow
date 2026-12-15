import { NextRequest } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { ensureReady } from "@/lib/db";
import { subscribeTenant } from "@/lib/notifications";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    await ensureReady();
    // EventSource cannot set Authorization headers — allow token query for SSE only.
    const q = req.nextUrl.searchParams.get("access_token");
    const authedReq =
      q && !req.headers.get("authorization")
        ? new NextRequest(req.url, {
            headers: { authorization: `Bearer ${q}` },
          })
        : req;
    const user = await requireUser(authedReq);
    const encoder = new TextEncoder();
    let cleanup: (() => void) | undefined;

    const stream = new ReadableStream({
      start(controller) {
        const send = (data: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        };
        send({ type: "connected", tenantId: user.tenant_id, at: new Date().toISOString() });
        cleanup = subscribeTenant(user.tenant_id, (event) => {
          send({ type: "notification", ...event });
        });
        const ping = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          } catch {
            clearInterval(ping);
          }
        }, 15000);
        const close = () => {
          clearInterval(ping);
          cleanup?.();
          try {
            controller.close();
          } catch {
            /* ignore */
          }
        };
        req.signal.addEventListener("abort", close);
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return new Response(JSON.stringify({ error: e.message }), { status: 401 });
    }
    return new Response(JSON.stringify({ error: "Server error" }), { status: 500 });
  }
}
