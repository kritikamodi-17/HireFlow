import { sql } from "./db";

export type NotificationEvent = {
  tenantId: string;
  eventType: string;
  title: string;
  body?: string;
  payload?: Record<string, unknown>;
};

type Listener = (event: NotificationEvent & { id: string; createdAt: string }) => void;

const g = globalThis as unknown as {
  hireflowNotifyListeners?: Map<string, Set<Listener>>;
};

function listeners() {
  return (g.hireflowNotifyListeners ??= new Map());
}

export function subscribeTenant(tenantId: string, listener: Listener): () => void {
  const map = listeners();
  const set = map.get(tenantId) ?? new Set();
  set.add(listener);
  map.set(tenantId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) map.delete(tenantId);
  };
}

export async function publishNotification(event: NotificationEvent) {
  const rows = await sql<{ id: string; created_at: string }>(
    `insert into notifications (tenant_id, event_type, title, body, payload)
     values ($1,$2,$3,$4,$5::jsonb)
     returning id, created_at`,
    [
      event.tenantId,
      event.eventType,
      event.title,
      event.body ?? "",
      JSON.stringify(event.payload ?? {}),
    ],
  );
  const full = {
    ...event,
    id: rows[0].id,
    createdAt: rows[0].created_at,
  };
  const set = listeners().get(event.tenantId);
  if (set) {
    for (const listener of set) listener(full);
  }
  return full;
}
