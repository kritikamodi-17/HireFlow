"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

export default function IntegrationsPage() {
  const [csv, setCsv] = useState(
    "email,fullName,phone,skills,yearsExperience\nats.import@example.com,ATS Import,555-0100,Java|Spring|Kafka,5",
  );
  const [importResult, setImportResult] = useState("");
  const [webhooks, setWebhooks] = useState<
    { id: string; url: string; events: string[]; active: boolean; secret?: string }[]
  >([]);
  const [url, setUrl] = useState("https://example.com/hireflow-webhook");
  const [createdSecret, setCreatedSecret] = useState("");

  async function load() {
    const rows = await fetch("/api/v1/webhooks", { headers: authHeaders() }).then((r) => r.json());
    setWebhooks(Array.isArray(rows) ? rows : []);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function importCsv() {
    const res = await fetch("/api/v1/candidates/import", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    setImportResult(`Imported ${data.imported}, skipped ${data.skipped}`);
  }

  async function createWebhook() {
    const res = await fetch("/api/v1/webhooks", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ url, events: ["application.stage_changed"] }),
    });
    const data = await res.json();
    setCreatedSecret(data.secret || "");
    await load();
  }

  async function flushDeliveries() {
    await fetch("/api/v1/webhooks", { method: "PUT", headers: authHeaders() });
    await load();
  }

  return (
    <AppShell title="ATS integrations">
      <div style={{ display: "grid", gap: "1.25rem" }}>
        <section className="card" style={{ padding: "1.25rem" }}>
          <h2 style={{ marginTop: 0 }}>CSV candidate import</h2>
          <p className="muted">Bulk import for ATS-style sync. Columns: email, fullName, phone, skills, yearsExperience.</p>
          <textarea className="textarea" value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} />
          <button className="btn" style={{ marginTop: "0.75rem" }} onClick={importCsv}>
            Import CSV
          </button>
          {importResult ? <p style={{ color: "var(--teal)" }}>{importResult}</p> : null}
        </section>

        <section className="card" style={{ padding: "1.25rem" }}>
          <h2 style={{ marginTop: 0 }}>Outbound webhooks</h2>
          <p className="muted">
            Stage changes are signed with HMAC-SHA256 (`X-HireFlow-Signature: sha256=…`) and retried up to 3 times.
            Demo delivery is simulated (URLs containing &quot;fail&quot; exercise retries).
          </p>
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} />
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
            <button className="btn" onClick={createWebhook}>
              Create webhook
            </button>
            <button className="btn secondary" onClick={flushDeliveries}>
              Process deliveries
            </button>
          </div>
          {createdSecret ? (
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              Signing secret (shown once): <code>{createdSecret}</code>
            </p>
          ) : null}
          <ul>
            {webhooks.map((w) => (
              <li key={w.id}>
                {w.url} — {(w.events || []).join(", ")}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
