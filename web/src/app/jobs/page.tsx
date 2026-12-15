"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Job = {
  id: string;
  title: string;
  location: string;
  status: string;
  application_count?: number;
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    location: "Remote",
    description: "",
    requiredSkills: "TypeScript, React, SQL",
  });

  async function load() {
    const res = await fetch("/api/v1/jobs", { headers: authHeaders() });
    const data = await res.json();
    setJobs(Array.isArray(data) ? data : data.jobs || []);
  }

  useEffect(() => {
    load().catch(() => setJobs([]));
  }, []);

  async function createJob() {
    await fetch("/api/v1/jobs", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        location: form.location,
        description: form.description,
        requiredSkills: form.requiredSkills.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    setOpen(false);
    setForm({ title: "", location: "Remote", description: "", requiredSkills: "TypeScript, React, SQL" });
    await load();
  }

  return (
    <AppShell
      title="Jobs"
      actions={
        <button className="btn" onClick={() => setOpen(true)}>
          New job
        </button>
      }
    >
      <div className="card" style={{ overflow: "hidden" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Location</th>
              <th>Status</th>
              <th>Apps</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id}>
                <td>
                  <Link href={`/jobs/${job.id}`} style={{ color: "var(--teal)", fontWeight: 600 }}>
                    {job.title}
                  </Link>
                </td>
                <td>{job.location}</td>
                <td>
                  <span className="badge">{job.status}</span>
                </td>
                <td>{job.application_count ?? 0}</td>
                <td>
                  <Link href={`/pipeline/${job.id}`} className="muted">
                    Pipeline →
                  </Link>
                </td>
              </tr>
            ))}
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No jobs yet. Create one or wait for seed data.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {open ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            display: "grid",
            placeItems: "center",
            padding: "1rem",
            zIndex: 40,
          }}
        >
          <div className="card" style={{ width: "min(520px, 100%)", padding: "1.5rem" }}>
            <h2 style={{ marginTop: 0 }}>Create job</h2>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <input
                className="input"
                placeholder="Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <input
                className="input"
                placeholder="Location"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
              <textarea
                className="textarea"
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <input
                className="input"
                placeholder="Required skills (comma-separated)"
                value={form.requiredSkills}
                onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
              />
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button className="btn secondary" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button className="btn" onClick={createJob} disabled={!form.title.trim()}>
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
