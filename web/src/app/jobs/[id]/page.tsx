"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Match = {
  application_id: string | null;
  candidate_id: string;
  full_name: string;
  email: string;
  skills: string[];
  stage: string | null;
  match_score: number;
  match_explanation: string;
  source: string;
};

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const [job, setJob] = useState<{ title: string; location: string; description: string } | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);

  useEffect(() => {
    if (!params.id) return;
    fetch(`/api/v1/jobs/${params.id}`, { headers: authHeaders() })
      .then((r) => r.json())
      .then(setJob)
      .catch(() => setJob(null));
    fetch(`/api/v1/jobs/${params.id}/matches`, { headers: authHeaders() })
      .then((r) => r.json())
      .then((d) => setMatches(d.matches || []))
      .catch(() => setMatches([]));
  }, [params.id]);

  return (
    <AppShell
      title={job?.title || "Job"}
      actions={
        <Link className="btn secondary" href={`/pipeline/${params.id}`}>
          Open pipeline
        </Link>
      }
    >
      {job ? (
        <div className="card" style={{ padding: "1.25rem", marginBottom: "1rem" }}>
          <div className="muted">{job.location}</div>
          <p style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>{job.description}</p>
        </div>
      ) : null}

      <div className="card" style={{ overflow: "hidden" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Score</th>
              <th>Stage</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((m) => (
              <tr key={`${m.candidate_id}-${m.application_id ?? "pool"}`}>
                <td>
                  <div style={{ fontWeight: 600 }}>{m.full_name}</div>
                  <div className="muted" style={{ fontSize: "0.85rem" }}>
                    {m.email}
                  </div>
                </td>
                <td>
                  <span className="badge">{Math.round(m.match_score * 100)}%</span>
                </td>
                <td>{m.stage || m.source}</td>
                <td className="muted" style={{ fontSize: "0.88rem", maxWidth: 420 }}>
                  {m.match_explanation}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
