"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Slot = { id: string; starts_at: string; ends_at: string; is_booked: boolean };

export default function InterviewPage() {
  const params = useParams<{ tenantSlug: string; id: string }>();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [booked, setBooked] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch(`/api/v1/careers/${params.tenantSlug}/applications/${params.id}/interview`);
    const data = await res.json();
    setSlots(data.slots || []);
    if (data.application?.interview_slot) setBooked(data.application.interview_slot);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.tenantSlug, params.id]);

  async function book(slotId: string) {
    setError("");
    const res = await fetch(`/api/v1/careers/${params.tenantSlug}/applications/${params.id}/interview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not book");
      await load();
      return;
    }
    setBooked(data.startsAt);
    await load();
  }

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "2rem 1.25rem" }}>
      <h1 style={{ color: "var(--teal)" }}>Book interview</h1>
      <p className="muted">Choose a free slot. Booked times are locked.</p>

      {booked ? (
        <div className="card" style={{ padding: "1rem", marginBottom: "1rem", borderColor: "rgba(15,118,110,0.35)" }}>
          You&apos;re booked for <strong>{new Date(booked).toLocaleString()}</strong>
        </div>
      ) : null}

      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}

      <div style={{ display: "grid", gap: "0.65rem" }}>
        {slots.map((s) => (
          <div key={s.id} className="card" style={{ padding: "0.9rem 1rem", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <strong>{new Date(s.starts_at).toLocaleString()}</strong>
              <div className="muted" style={{ fontSize: "0.85rem" }}>
                until {new Date(s.ends_at).toLocaleTimeString()}
              </div>
            </div>
            <button className="btn" disabled={s.is_booked || !!booked} onClick={() => book(s.id)}>
              {s.is_booked ? "Booked" : "Book"}
            </button>
          </div>
        ))}
        {!slots.length ? <p className="muted">No slots available.</p> : null}
      </div>
    </main>
  );
}
