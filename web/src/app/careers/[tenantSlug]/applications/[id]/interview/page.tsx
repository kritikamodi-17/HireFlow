"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Slot = { id: string; starts_at: string; ends_at: string; is_booked: boolean };

export default function InterviewPage() {
  const params = useParams<{ tenantSlug: string; id: string }>();
  const [token, setToken] = useState("");
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch(
      `/api/v1/careers/${params.tenantSlug}/applications/${params.id}/interview?token=${encodeURIComponent(token)}`,
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to load slots");
      return;
    }
    setSlots(data.slots || []);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.tenantSlug, params.id, token]);

  async function book(slotId: string) {
    const res = await fetch(
      `/api/v1/careers/${params.tenantSlug}/applications/${params.id}/interview?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId, token }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Booking failed");
      await load();
      return;
    }
    setMessage(`Booked for ${data.startsAt}`);
    setError("");
    await load();
  }

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "2rem 1.25rem" }}>
      <h1 style={{ color: "var(--teal)" }}>Book an interview</h1>
      <p className="muted">Only free slots are shown. Double booking is blocked.</p>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      {message ? <p style={{ color: "var(--ok)" }}>{message}</p> : null}
      <div className="card" style={{ padding: "1rem", display: "grid", gap: "0.6rem" }}>
        {slots
          .filter((s) => !s.is_booked)
          .map((s) => (
            <div
              key={s.id}
              style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center" }}
            >
              <span>{new Date(s.starts_at).toLocaleString()}</span>
              <button className="btn" onClick={() => book(s.id)}>
                Book
              </button>
            </div>
          ))}
        {slots.filter((s) => !s.is_booked).length === 0 ? (
          <p className="muted">No free slots right now.</p>
        ) : null}
      </div>
    </main>
  );
}
