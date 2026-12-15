"use client";

import { useEffect, useState } from "react";

/** Unobtrusive banner for no-DB (PGlite) Vercel demos only. */
export function DemoBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/auth/demo-info")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.ephemeral === true) setShow(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!show) return null;

  return (
    <div
      role="status"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        padding: "0.4rem 1rem",
        fontSize: "0.8rem",
        textAlign: "center",
        background: "rgba(15, 118, 110, 0.1)",
        borderBottom: "1px solid rgba(15, 118, 110, 0.18)",
        color: "var(--ink, #0f172a)",
      }}
    >
      Live demo — sample data, changes may reset
    </div>
  );
}
