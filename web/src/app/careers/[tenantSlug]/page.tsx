"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Job = {
  id: string;
  title: string;
  location: string;
  description: string;
};

export default function CareersPage() {
  const params = useParams<{ tenantSlug: string }>();
  const [tenantName, setTenantName] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => {
    fetch(`/api/v1/careers/${params.tenantSlug}/jobs`)
      .then((r) => r.json())
      .then((d) => {
        setTenantName(d.tenant?.name || params.tenantSlug);
        setJobs(d.jobs || []);
      })
      .catch(() => setJobs([]));
  }, [params.tenantSlug]);

  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "2.5rem 1.25rem" }}>
      <p className="muted" style={{ textTransform: "uppercase", letterSpacing: "0.08em", fontSize: "0.75rem" }}>
        Careers
      </p>
      <h1 style={{ margin: "0.2rem 0 0.5rem", fontSize: "2.4rem", color: "var(--teal)" }}>
        {tenantName}
      </h1>
      <p className="muted">Open roles — apply in minutes.</p>

      <div style={{ display: "grid", gap: "0.85rem", marginTop: "1.5rem" }}>
        {jobs.map((job) => (
          <Link
            key={job.id}
            href={`/careers/${params.tenantSlug}/jobs/${job.id}`}
            className="card"
            style={{ padding: "1.15rem 1.25rem", display: "block" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
              <strong style={{ fontSize: "1.1rem" }}>{job.title}</strong>
              <span className="badge">{job.location}</span>
            </div>
            <p className="muted" style={{ marginBottom: 0, marginTop: 8 }}>
              {job.description.slice(0, 160)}…
            </p>
          </Link>
        ))}
        {!jobs.length ? <p className="muted">No open roles right now.</p> : null}
      </div>
    </main>
  );
}
