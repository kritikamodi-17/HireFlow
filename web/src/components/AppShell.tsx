"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/jobs", label: "Jobs" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/analytics", label: "Analytics" },
  { href: "/messages", label: "Messages" },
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

  useEffect(() => {
    if (!localStorage.getItem("hireflow_token")) {
      router.replace("/login");
    }
  }, [router]);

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
        <div style={{ marginTop: "1.25rem" }}>{children}</div>
      </div>
    </div>
  );
}
