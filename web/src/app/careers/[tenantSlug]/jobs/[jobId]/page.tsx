"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

export default function ApplyPage() {
  const params = useParams<{ tenantSlug: string; jobId: string }>();
  const router = useRouter();
  const [job, setJob] = useState<{ title: string; location: string; description: string } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`/api/v1/careers/${params.tenantSlug}/jobs/${params.jobId}`)
      .then((r) => r.json())
      .then((d) => setJob(d.job))
      .catch(() => setJob(null));
  }, [params.tenantSlug, params.jobId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.set("fullName", fullName);
      form.set("email", email);
      form.set("phone", phone);
      form.set("resumeText", resumeText);
      if (file) form.set("resume", file);
      const res = await fetch(`/api/v1/careers/${params.tenantSlug}/jobs/${params.jobId}/apply`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Apply failed");
        return;
      }
      router.push(data.screenUrl);
    } catch {
      setError("Unable to submit application");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.25rem" }}>
      <h1 style={{ color: "var(--teal)", marginBottom: 4 }}>{job?.title || "Role"}</h1>
      <p className="muted">{job?.location}</p>
      <div className="card" style={{ padding: "1.25rem", marginBottom: "1rem" }}>
        <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{job?.description}</p>
      </div>

      <form className="card" style={{ padding: "1.25rem", display: "grid", gap: "0.75rem" }} onSubmit={onSubmit}>
        <h2 style={{ margin: 0 }}>Apply</h2>
        <input className="input" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <textarea
          className="textarea"
          placeholder="Paste resume text (fallback if no file)"
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
        />
        <input
          type="file"
          accept=".txt,.pdf,text/plain,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {error ? <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p> : null}
        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Submitting…" : "Submit application"}
        </button>
      </form>
    </main>
  );
}
