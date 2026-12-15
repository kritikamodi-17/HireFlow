"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("recruiter@acme.com");
  const [password, setPassword] = useState("");
  const [demoPassword, setDemoPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/v1/auth/demo-info")
      .then((r) => r.json())
      .then((d) => {
        if (d.password) {
          setDemoPassword(d.password);
          setPassword(d.password);
        }
      })
      .catch(() => undefined);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      if (data.token) {
        localStorage.setItem("hireflow_token", data.token);
      }
      router.push("/dashboard");
    } catch {
      setError("Unable to reach the server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
      }}
    >
      <div
        className="card login-card"
        style={{
          width: "min(440px, 100%)",
          padding: "2.25rem",
        }}
      >
        <p
          className="muted"
          style={{ margin: 0, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: "0.75rem" }}
        >
          Recruiting platform
        </p>
        <h1 style={{ fontSize: "2.6rem", margin: "0.35rem 0 0.5rem", color: "var(--teal)" }}>
          HireFlow
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: "1.5rem" }}>
          Match, screen, and hire with an embedded demo data plane.
        </p>

        <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.85rem" }}>
          <label>
            <span className="muted" style={{ display: "block", marginBottom: 6, fontSize: "0.85rem" }}>
              Email
            </span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            <span className="muted" style={{ display: "block", marginBottom: 6, fontSize: "0.85rem" }}>
              Password
            </span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error ? (
            <p style={{ color: "var(--danger)", margin: 0, fontSize: "0.9rem" }}>
              {error}
            </p>
          ) : null}
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div
          style={{
            marginTop: "1.5rem",
            padding: "0.9rem 1rem",
            borderRadius: 10,
            background: "rgba(15, 118, 110, 0.06)",
            border: "1px solid rgba(15, 118, 110, 0.12)",
          }}
        >
          <strong style={{ display: "block", marginBottom: 6 }}>Demo credentials</strong>
          <p className="muted" style={{ margin: "0.2rem 0", fontSize: "0.9rem" }}>
            recruiter@acme.com
          </p>
          <p className="muted" style={{ margin: "0.2rem 0", fontSize: "0.9rem" }}>
            admin@acme.com
          </p>
          <p className="muted" style={{ margin: "0.45rem 0 0", fontSize: "0.85rem" }}>
            Password (runtime-generated):{" "}
            <code style={{ color: "var(--teal)" }}>{demoPassword || "loading…"}</code>
          </p>
        </div>
      </div>
    </main>
  );
}
