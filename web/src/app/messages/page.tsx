"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Msg = {
  id: string;
  channel: string;
  direction: string;
  status: string;
  to_address: string;
  subject: string | null;
  body: string;
  candidate_name: string | null;
  campaign_name: string | null;
  created_at: string;
};

export default function MessagesPage() {
  const [messages, setMessages] = useState<Msg[]>([]);

  useEffect(() => {
    fetch("/api/v1/messages", { headers: authHeaders() })
      .then((r) => r.json())
      .then((d) => setMessages(Array.isArray(d) ? d : []))
      .catch(() => setMessages([]));
  }, []);

  return (
    <AppShell title="Messages">
      <p className="muted" style={{ marginTop: 0 }}>
        Simulated SMS/email inbox (MessageLog).
      </p>
      <div className="card" style={{ padding: "0.5rem 1rem" }}>
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              padding: "0.95rem 0",
              borderBottom: "1px solid var(--slate-200)",
              display: "grid",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span className="badge">{m.channel}</span>
              <strong>{m.direction}</strong>
              <span className="muted">{m.status}</span>
              <span className="muted" style={{ marginLeft: "auto", fontSize: "0.85rem" }}>
                {new Date(m.created_at).toLocaleString()}
              </span>
            </div>
            <div>
              {m.candidate_name || m.to_address}
              {m.campaign_name ? <span className="muted"> · {m.campaign_name}</span> : null}
            </div>
            {m.subject ? <div style={{ fontWeight: 600 }}>{m.subject}</div> : null}
            <div className="muted">{m.body}</div>
          </div>
        ))}
        {!messages.length ? <p className="muted">No messages yet.</p> : null}
      </div>
    </AppShell>
  );
}
