import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "RAG Learning Platform — AI Study Platform Grounded in Your Material",
};

const pillars = [
  {
    icon: "🎯",
    title: "100% Grounded Answers",
    description:
      "Every answer, summary, and quiz question is derived strictly from your uploaded PDFs or notes. If the material doesn't contain it, the AI says so instead of hallucinating.",
    badge: "Zero Guesswork",
    color: "var(--brand-purple)",
    bg: "rgba(124, 58, 237, 0.1)",
  },
  {
    icon: "📑",
    title: "Precise Page Citations",
    description:
      "Every response links directly to the specific document name and page number. Click any citation to inspect the source text excerpt instantly.",
    badge: "Audit Every Fact",
    color: "var(--brand-cyan)",
    bg: "rgba(6, 182, 212, 0.1)",
  },
  {
    icon: "🧠",
    title: "Spaced-Repetition Flashcards",
    description:
      "Generated automatically from key concepts in your material. Review using the proven SM-2 algorithm (Again / Hard / Good / Easy) for permanent retention.",
    badge: "SM-2 Scheduling",
    color: "var(--brand-amber)",
    bg: "rgba(245, 158, 11, 0.1)",
  },
  {
    icon: "📝",
    title: "Adaptive Quizzes & Scoring",
    description:
      "Generate MCQs, true/false, and short-answer quizzes with selectable difficulty. Get instant grading, full explanations, and source passages for each question.",
    badge: "Instant Grading",
    color: "var(--brand-green)",
    bg: "rgba(16, 185, 129, 0.1)",
  },
];

const workflows = [
  { step: "01", title: "Create Courses", desc: "Organize by subject with isolated Pinecone vector namespaces." },
  { step: "02", title: "Upload Notes & PDFs", desc: "Chunked into ~800 tokens with heading & page metadata preserved." },
  { step: "03", title: "Chat with AI Tutor", desc: "Choose Explain Simply, In-Depth, or Exam-Style modes with citations." },
  { step: "04", title: "Master with Flashcards & Quizzes", desc: "Track weak topics and generate targeted revision plans before exams." },
];

export default function HomePage() {
  return (
    <div>
      {/* ── Hero Section ─────────────────────────────────────────────────── */}
      <section
        style={{
          padding: "6rem 0 4rem",
          textAlign: "center",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            top: "15%",
            left: "15%",
            width: "420px",
            height: "420px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(124,58,237,0.18) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />
        <div
          aria-hidden
          style={{
            position: "absolute",
            bottom: "10%",
            right: "15%",
            width: "380px",
            height: "380px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(6,182,212,0.14) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />

        <div className="container" style={{ position: "relative", zIndex: 1 }}>
          <div style={{ marginBottom: "1.5rem" }}>
            <span
              className="badge badge-purple"
              style={{
                fontSize: "0.85rem",
                padding: "0.4rem 1rem",
                borderRadius: "var(--radius-full)",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              ✨ Powered by Google Gemini 2.5 Flash & Pinecone Vector DB
            </span>
          </div>

          <h1
            style={{
              fontSize: "clamp(2.4rem, 5vw, 4rem)",
              fontWeight: 900,
              marginBottom: "1.25rem",
              lineHeight: 1.15,
            }}
          >
            Master Any Subject From{" "}
            <span
              style={{
                background: "linear-gradient(135deg, #a78bfa 0%, #06b6d4 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Your Own Material
            </span>
          </h1>

          <p
            style={{
              fontSize: "clamp(1.05rem, 2vw, 1.25rem)",
              maxWidth: "760px",
              margin: "0 auto 2.5rem",
              color: "var(--text-secondary)",
              lineHeight: 1.7,
            }}
          >
            Upload your lecture slides, textbooks, and notes. RAG Learning Platform builds an AI tutor
            that answers questions with verifiable page citations, generates spaced-repetition flashcards,
            creates tailored quizzes, and tracks your progress.
          </p>

          <div
            style={{
              display: "flex",
              gap: "1rem",
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <Link
              href="/dashboard"
              className="btn btn-primary"
              style={{ padding: "0.85rem 2rem", fontSize: "1rem" }}
            >
              🚀 Open Dashboard
            </Link>
            <Link
              href="/login"
              className="btn btn-secondary"
              style={{ padding: "0.85rem 2rem", fontSize: "1rem" }}
            >
              ⚡ Instant Demo Login
            </Link>
          </div>
        </div>
      </section>

      {/* ── Feature Pillars ──────────────────────────────────────────────── */}
      <section style={{ padding: "4rem 0 6rem" }}>
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <h2 style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>
              Built for Students Who Value Truth Over Hallucinations
            </h2>
            <p style={{ color: "var(--text-secondary)", maxWidth: "620px", margin: "0 auto" }}>
              Traditional LLMs guess when they don&apos;t know. Our RAG engine extracts only verified
              passages from your textbooks and documents.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "1.5rem",
            }}
          >
            {pillars.map((item, idx) => (
              <div
                key={idx}
                className="glass-card"
                style={{
                  padding: "2rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                  position: "relative",
                  background: item.bg,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontSize: "2.2rem" }}>{item.icon}</div>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: item.color,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {item.badge}
                  </span>
                </div>
                <h3 style={{ fontSize: "1.25rem", color: "#fff" }}>{item.title}</h3>
                <p style={{ fontSize: "0.92rem", lineHeight: 1.6, color: "var(--text-secondary)" }}>
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ─────────────────────────────────────────────────── */}
      <section
        style={{
          padding: "4rem 0 6rem",
          background: "rgba(10, 10, 31, 0.5)",
          borderTop: "1px solid var(--border-subtle)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <h2 style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>
              Your 4-Step Learning Workflow
            </h2>
            <p style={{ color: "var(--text-secondary)", maxWidth: "600px", margin: "0 auto" }}>
              From raw course notes to exam-ready mastery in minutes.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "1.5rem",
            }}
          >
            {workflows.map((wf, idx) => (
              <div
                key={idx}
                className="glass-card"
                style={{ padding: "1.75rem" }}
              >
                <div
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 800,
                    color: "var(--brand-cyan)",
                    marginBottom: "0.75rem",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  STEP {wf.step}
                </div>
                <h4 style={{ fontSize: "1.15rem", marginBottom: "0.5rem", color: "#fff" }}>
                  {wf.title}
                </h4>
                <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  {wf.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Call To Action ───────────────────────────────────────────────── */}
      <section style={{ padding: "6rem 0", textAlign: "center" }}>
        <div className="container">
          <div
            className="glass-card"
            style={{
              padding: "4rem 2rem",
              maxWidth: "800px",
              margin: "0 auto",
              background: "linear-gradient(145deg, rgba(124,58,237,0.15) 0%, rgba(6,182,212,0.1) 100%)",
              border: "1px solid var(--border-accent)",
            }}
          >
            <h2 style={{ fontSize: "2.2rem", marginBottom: "1rem" }}>
              Ready to Upgrade Your Study Game?
            </h2>
            <p
              style={{
                fontSize: "1.05rem",
                color: "var(--text-secondary)",
                maxWidth: "540px",
                margin: "0 auto 2rem",
              }}
            >
              Create your first course, upload a chapter, and see how much faster you learn when every answer
              is backed by your source textbook.
            </p>
            <Link
              href="/register"
              className="btn btn-primary"
              style={{ padding: "0.9rem 2.5rem", fontSize: "1.05rem" }}
            >
              Get Started Free →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
