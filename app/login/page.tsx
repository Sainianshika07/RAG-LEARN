"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BrandIcon } from "@/components/BrandIcon";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid email or password. Please try again.");
    } else {
      router.push("/dashboard");
    }
  }

  function fillDemo() {
    setEmail("demo@ragagents.com");
    setPassword("demo1234");
  }

  return (
    <div
      style={{
        minHeight: "calc(100vh - 70px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem 1rem",
      }}
    >
      <div style={{ width: "100%", maxWidth: "440px" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div
            style={{
              marginBottom: "0.9rem",
              display: "inline-block",
              animation: "float 3s ease-in-out infinite",
            }}
          >
            <BrandIcon size={56} />
          </div>
          <h1 style={{ fontSize: "1.9rem", marginBottom: "0.5rem" }}>
            Welcome back
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
            Sign in to continue studying on RAG Learning Platform
          </p>
        </div>

        {/* Card */}
        <div
          className="glass-card"
          style={{
            padding: "2.2rem",
            background:
              "linear-gradient(145deg, rgba(124,58,237,0.08) 0%, rgba(6,182,212,0.04) 100%)",
            borderColor: "var(--border-accent)",
          }}
        >
          {error && (
            <div className="alert alert-error" style={{ marginBottom: "1.25rem" }}>
              ⚠️ {error}
            </div>
          )}

          {/* Quick Demo Pill */}
          <div
            style={{
              padding: "0.75rem 1rem",
              background: "rgba(6, 182, 212, 0.1)",
              border: "1px dashed rgba(6, 182, 212, 0.4)",
              borderRadius: "var(--radius-md)",
              marginBottom: "1.5rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--brand-cyan)" }}>
                ⚡ Instant Demo Access
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                demo@ragagents.com / demo1234
              </div>
            </div>
            <button
              type="button"
              onClick={fillDemo}
              className="btn btn-sm btn-secondary"
              style={{ fontSize: "0.75rem", padding: "0.3rem 0.6rem" }}
            >
              Fill Demo
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div className="form-group">
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className="form-input"
                placeholder="student@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password" style={{ display: "flex", justifyContent: "space-between" }} className="form-label">
                <span>Password</span>
              </label>
              <input
                id="login-password"
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button
              id="login-submit-btn"
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: "100%", marginTop: "0.5rem" }}
            >
              {loading ? (
                <>
                  <span className="spinner" /> Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <div
            style={{
              marginTop: "1.5rem",
              paddingTop: "1.5rem",
              borderTop: "1px solid var(--border-subtle)",
              textAlign: "center",
              fontSize: "0.875rem",
              color: "var(--text-muted)",
            }}
          >
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              style={{ color: "var(--brand-cyan)", fontWeight: 600, textDecoration: "none" }}
            >
              Get started for free
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
