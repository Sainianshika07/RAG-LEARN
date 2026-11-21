"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";

export function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();

  return (
    <nav className="navbar" style={{ position: "sticky", top: 0, zIndex: 100 }}>
      <div className="container">
        <div className="navbar-inner" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "70px" }}>
          <Link href="/" className="navbar-logo" style={{ display: "flex", alignItems: "center", gap: "0.6rem", textDecoration: "none" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #7c3aed 0%, #06b6d4 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.2rem",
                boxShadow: "0 0 16px rgba(124, 58, 237, 0.4)",
              }}
            >
              📚
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 800, fontSize: "1.1rem", letterSpacing: "-0.02em", color: "#fff" }}>
                RAG Learn
              </span>
              <span style={{ fontSize: "0.65rem", color: "var(--brand-cyan)", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>
                Study Platform
              </span>
            </div>
          </Link>

          <div className="navbar-links" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            {session ? (
              <>
                <Link
                  href="/dashboard"
                  className={`btn btn-sm ${pathname.startsWith("/dashboard") || pathname.startsWith("/courses") ? "btn-primary" : "btn-secondary"}`}
                  id="nav-dashboard-link"
                >
                  📖 Dashboard
                </Link>
                <Link
                  href="/profile"
                  className={`btn btn-sm ${pathname === "/profile" ? "btn-primary" : "btn-secondary"}`}
                  id="nav-profile-link"
                >
                  👤 Profile
                </Link>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    marginLeft: "0.25rem",
                    paddingLeft: "0.75rem",
                    borderLeft: "1px solid var(--border-subtle)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.85rem",
                      color: "var(--text-secondary)",
                      maxWidth: "120px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {session.user?.name || session.user?.email?.split("@")[0]}
                  </span>
                  <button
                    id="nav-signout-btn"
                    onClick={() => signOut({ callbackUrl: "/" })}
                    className="btn btn-sm btn-secondary"
                    style={{ padding: "0.4rem 0.8rem", fontSize: "0.8rem" }}
                  >
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <>
                <Link href="/login" className="btn btn-sm btn-secondary" id="nav-login-link">
                  Sign in
                </Link>
                <Link href="/register" className="btn btn-sm btn-primary" id="nav-register-link">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
