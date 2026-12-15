"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Overview = {
  openJobs: number;
  candidates: number;
  applications: number;
  responseRate: number;
  timeToHireDays: number | null;
  funnel: { stage: string; count: number }[];
};

export default function AnalyticsPage() {
  const [data, setData] = useState<Overview | null>(null);

  useEffect(() => {
    fetch("/api/v1/analytics/overview", { headers: authHeaders() })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const max = Math.max(1, ...(data?.funnel.map((f) => f.count) || [1]));

  return (
    <AppShell title="Analytics">
      <div className="grid-stats">
        {[
          ["Response rate", data ? `${Math.round(data.responseRate * 100)}%` : "—"],
          ["Time to hire", data?.timeToHireDays != null ? `${data.timeToHireDays} days` : "—"],
          ["Applications", data?.applications ?? "—"],
          ["Open jobs", data?.openJobs ?? "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="card stat">
            <div className="muted">{label}</div>
            <div className="value">{value}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginTop: "1.25rem", padding: "1.25rem" }}>
        <h3 style={{ marginTop: 0 }}>Funnel drop-off</h3>
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {(data?.funnel || []).map((f) => (
            <div key={f.stage}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span>{f.stage}</span>
                <span className="muted">{f.count}</span>
              </div>
              <div style={{ height: 10, background: "var(--slate-200)", borderRadius: 999 }}>
                <div
                  style={{
                    width: `${(f.count / max) * 100}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: "linear-gradient(90deg, #0f766e, #14b8a6)",
                    transition: "width 0.4s ease",
                  }}
                />
              </div>
            </div>
          ))}
          {!data?.funnel?.length ? <p className="muted">No funnel data yet.</p> : null}
        </div>
      </div>
    </AppShell>
  );
}
