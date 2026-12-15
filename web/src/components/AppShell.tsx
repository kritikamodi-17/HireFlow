"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { authHeaders } from "@/lib/client-auth";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/jobs", label: "Jobs" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/analytics", label: "Analytics" },
  { href: "/messages", label: "Messages" },
  { href: "/integrations", label: "Integrations" },
];

export function AppShell({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("hireflow_token")) {
      router.replace("/login");
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("hireflow_token");
    if (!token) return;
    const es = new EventSource(`/api/v1/notifications/stream?access_token=${encodeURIComponent(token)}`);
    // EventSource cannot set Authorization headers; also accept token via query in stream route.
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === "notification") {
          setToast(`${data.title}`);
          setTimeout(() => setToast(null), 4500);
        }
      } catch {
        /* ignore */
      }
    };
    es.onerror = () => {
      es.close();
    };
    return () => es.close();
  }, []);

  // Poll fallback every 30s
  useEffect(() => {
    const t = setInterval(() => {
      fetch("/api/v1/notifications?limit=1", { headers: authHeaders() }).catch(() => undefined);
    }, 30000);
    return () => clearInterval(t);
  }, []);

  function logout() {
    localStorage.removeItem("hireflow_token");
    router.push("/login");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">HireFlow</div>
        <nav className="nav">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={pathname.startsWith(link.href) ? "active" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <button className="btn ghost" style={{ marginTop: "auto" }} onClick={logout}>
          Sign out
        </button>
      </aside>
      <div className="main">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center" }}>
          <h1 style={{ margin: 0 }}>{title}</h1>
          {actions}
        </div>
        {toast ? (
          <div
            style={{
              marginTop: "0.75rem",
              padding: "0.65rem 0.9rem",
              borderRadius: 10,
              background: "rgba(15,118,110,0.12)",
              border: "1px solid rgba(15,118,110,0.25)",
              color: "var(--teal)",
              fontWeight: 600,
            }}
          >
            {toast}
          </div>
        ) : null}
        <div style={{ marginTop: "1.25rem" }}>{children}</div>
      </div>
    </div>
  );
}
