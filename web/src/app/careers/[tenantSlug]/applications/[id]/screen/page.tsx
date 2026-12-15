"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Q = { question_order: number; prompt: string };

export default function ScreenPage() {
  const params = useParams<{ tenantSlug: string; id: string }>();
  const [token, setToken] = useState("");
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [answers, setAnswers] = useState<{ q: string; a: string }[]>([]);
  const [current, setCurrent] = useState("");
  const [answer, setAnswer] = useState("");
  const [complete, setComplete] = useState(false);
  const [interviewUrl, setInterviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(
      `/api/v1/careers/${params.tenantSlug}/applications/${params.id}/screen?token=${encodeURIComponent(token)}`,
    )
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Unauthorized");
        return d;
      })
      .then((d) => {
        setQuestions(d.questions || []);
        setAnswers(d.answers || []);
        setComplete(!!d.screeningComplete);
        const next = (d.questions || [])[(d.answers || []).length]?.prompt;
        setCurrent(next || "");
        if (d.screeningComplete) {
          setInterviewUrl(
            `/careers/${params.tenantSlug}/applications/${params.id}/interview?token=${encodeURIComponent(token)}`,
          );
        }
      })
      .catch((e) => setError(e.message));
  }, [params.tenantSlug, params.id, token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const res = await fetch(
      `/api/v1/careers/${params.tenantSlug}/applications/${params.id}/screen?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: current, answer, token }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed");
      return;
    }
    setAnswers(data.answers || []);
    setComplete(!!data.screeningComplete);
    setInterviewUrl(data.interviewUrl);
    setCurrent(data.nextQuestion || "");
    setAnswer("");
  }

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "2rem 1.25rem" }}>
      <h1 style={{ color: "var(--teal)" }}>AI screening chat</h1>
      <p className="muted">Answer a few quick questions about your fit.</p>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}

      <div className="card" style={{ padding: "1.25rem", display: "grid", gap: "0.85rem" }}>
        {answers.map((a, i) => (
          <div key={i}>
            <div className="muted" style={{ fontSize: "0.85rem" }}>
              Q{i + 1}. {a.q}
            </div>
            <div style={{ marginTop: 4 }}>{a.a}</div>
          </div>
        ))}

        {complete ? (
          <div>
            <p style={{ color: "var(--ok)", fontWeight: 600 }}>Screening complete.</p>
            {interviewUrl ? (
              <Link className="btn" href={interviewUrl}>
                Book interview slot
              </Link>
            ) : null}
          </div>
        ) : (
          <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.7rem" }}>
            <strong>{current || questions[answers.length]?.prompt || "Loading…"}</strong>
            <textarea className="textarea" value={answer} onChange={(e) => setAnswer(e.target.value)} required />
            <button className="btn" type="submit" disabled={!current && !questions[answers.length]}>
              Send answer
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
