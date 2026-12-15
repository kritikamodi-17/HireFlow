"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Stats = {
  openJobs: number;
  candidates: number;
  applications: number;
  responseRate: number;
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/v1/analytics/overview", { headers: authHeaders() })
      .then((r) => r.json())
      .then((data) => setStats(data))
      .catch(() => setStats(null));
  }, []);

  return (
    <AppShell title="Dashboard">
      <p className="muted" style={{ marginTop: 0 }}>
        Pipeline health across your open roles.
      </p>
      <div className="grid-stats" style={{ marginTop: "1.25rem" }}>
        {[
          ["Open jobs", stats?.openJobs ?? "—"],
          ["Candidates", stats?.candidates ?? "—"],
          ["Applications", stats?.applications ?? "—"],
          ["Response rate", stats ? `${Math.round(stats.responseRate * 100)}%` : "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="card stat">
            <div className="muted">{label}</div>
            <div className="value">{value}</div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
