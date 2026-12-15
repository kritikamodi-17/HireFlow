"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Campaign = {
  id: string;
  name: string;
  channel: string;
  status: string;
  recipient_count: number;
  message_count: number;
};

type Candidate = { id: string; full_name: string; email: string };
type Job = { id: string; title: string };
type Msg = {
  id: string;
  candidate_name: string;
  channel: string;
  status: string;
  body: string;
  direction: string;
};

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState({
    name: "Outreach wave",
    channel: "WHATSAPP",
    jobId: "",
    templateBody:
      "Hi {{firstName}}, {{company}} is hiring for {{jobTitle}}. Interested in a quick chat?",
  });

  async function load() {
    const [c, cand, j] = await Promise.all([
      fetch("/api/v1/campaigns", { headers: authHeaders() }).then((r) => r.json()),
      fetch("/api/v1/candidates?limit=40", { headers: authHeaders() }).then((r) => r.json()),
      fetch("/api/v1/jobs", { headers: authHeaders() }).then((r) => r.json()),
    ]);
    setCampaigns(Array.isArray(c) ? c : []);
    setCandidates(Array.isArray(cand) ? cand : []);
    setJobs(Array.isArray(j) ? j : []);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function create() {
    await fetch("/api/v1/campaigns", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        jobId: form.jobId || null,
        candidateIds: selected,
        sendImmediately: true,
      }),
    });
    setOpen(false);
    setSelected([]);
    await load();
  }

  async function viewMessages(id: string) {
    const rows = await fetch(`/api/v1/campaigns/${id}/messages`, { headers: authHeaders() }).then(
      (r) => r.json(),
    );
    setMessages(Array.isArray(rows) ? rows : []);
  }

  async function runFollowups() {
    await fetch("/api/v1/internal/run-followups", {
      method: "POST",
      headers: authHeaders(),
    });
    if (messages.length && campaigns[0]) await viewMessages(campaigns[0].id);
    else await load();
  }

  return (
    <AppShell
      title="Campaigns"
      actions={
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button className="btn secondary" onClick={runFollowups}>
            Run follow-ups
          </button>
          <button className="btn" onClick={() => setOpen(true)}>
            New campaign
          </button>
        </div>
      }
    >
      <div className="card" style={{ overflow: "hidden" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Channel</th>
              <th>Status</th>
              <th>Recipients</th>
              <th>Messages</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>
                  <span className="badge">{c.channel}</span>
                </td>
                <td>{c.status}</td>
                <td>{c.recipient_count}</td>
                <td>{c.message_count}</td>
                <td>
                  <button className="btn ghost" onClick={() => viewMessages(c.id)}>
                    Logs
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {messages.length ? (
        <div className="card" style={{ marginTop: "1rem", padding: "1rem" }}>
          <h3 style={{ marginTop: 0 }}>Message logs</h3>
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {messages.map((m) => (
              <div key={m.id} style={{ borderBottom: "1px solid var(--slate-200)", paddingBottom: 8 }}>
                <strong>
                  {m.direction} · {m.candidate_name || "—"} · {m.status}
                </strong>
                <div className="muted" style={{ fontSize: "0.9rem" }}>
                  {m.body}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {open ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.45)",
            display: "grid",
            placeItems: "center",
            zIndex: 40,
            padding: "1rem",
          }}
        >
          <div className="card" style={{ width: "min(640px, 100%)", padding: "1.5rem", maxHeight: "90vh", overflow: "auto" }}>
            <h2 style={{ marginTop: 0 }}>Create campaign</h2>
            <div style={{ display: "grid", gap: "0.7rem" }}>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <select className="select" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                <option value="EMAIL">EMAIL</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WHATSAPP</option>
              </select>
              <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                Variables: {"{{firstName}}"}, {"{{jobTitle}}"}, {"{{company}}"}, {"{{name}}"}
              </p>
              <select className="select" value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value })}>
                <option value="">No job</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
              <textarea
                className="textarea"
                value={form.templateBody}
                onChange={(e) => setForm({ ...form, templateBody: e.target.value })}
              />
              <div>
                <strong>Candidates</strong>
                <div style={{ maxHeight: 180, overflow: "auto", marginTop: 8 }}>
                  {candidates.map((c) => (
                    <label key={c.id} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                      <input
                        type="checkbox"
                        checked={selected.includes(c.id)}
                        onChange={(e) =>
                          setSelected((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id),
                          )
                        }
                      />
                      {c.full_name} <span className="muted">({c.email})</span>
                    </label>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button className="btn secondary" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button className="btn" onClick={create} disabled={!selected.length}>
                  Send campaign
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
