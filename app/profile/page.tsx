"use client";

import { useSession, signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

interface ProfileStats {
  courseCount: number;
  documentCount: number;
  quizCount: number;
  flashcardCount: number;
  dueFlashcards: number;
}

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const [stats, setStats] = useState<ProfileStats>({
    courseCount: 0,
    documentCount: 0,
    quizCount: 0,
    flashcardCount: 0,
    dueFlashcards: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const res = await fetch("/api/courses");
        if (res.ok) {
          const data = await res.json();
          const courses = data.courses || [];
          let docs = 0;
          let quizzes = 0;
          let cards = 0;
          let due = 0;
          for (const c of courses) {
            docs += c._count?.documents || 0;
            quizzes += c._count?.quizzes || 0;
            cards += c._count?.flashcards || 0;
            due += c.dueFlashcards || 0;
          }
          setStats({
            courseCount: courses.length,
            documentCount: docs,
            quizCount: quizzes,
            flashcardCount: cards,
            dueFlashcards: due,
          });
        }
      } catch (err) {
        console.error("Failed to load profile stats:", err);
      } finally {
        setLoading(false);
      }
    }

    if (session?.user) {
      loadStats();
    }
  }, [session]);

  if (status === "loading") {
    return (
      <div className="container" style={{ padding: "4rem 0", textAlign: "center" }}>
        <div className="spinner" style={{ margin: "0 auto 1rem" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading profile...</p>
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div className="container" style={{ padding: "4rem 0", textAlign: "center" }}>
        <h2>Sign in required</h2>
        <p style={{ margin: "1rem 0" }}>Please sign in to view your learning profile.</p>
        <Link href="/login" className="btn btn-primary">
          Sign In
        </Link>
      </div>
    );
  }

  const statCards = [
    { label: "Enrolled Courses", value: stats.courseCount, icon: "📚", color: "var(--brand-purple)" },
    { label: "Uploaded Documents", value: stats.documentCount, icon: "📄", color: "var(--brand-cyan)" },
    { label: "Active Quizzes", value: stats.quizCount, icon: "📝", color: "var(--brand-green)" },
    { label: "Flashcards Total", value: stats.flashcardCount, icon: "🧠", color: "var(--brand-amber)" },
  ];

  return (
    <div className="container" style={{ padding: "3rem 1.5rem 5rem" }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {/* Profile Header */}
        <div
          className="glass-card"
          style={{
            padding: "2.5rem",
            marginBottom: "2rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1.5rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
            <div
              style={{
                width: "72px",
                height: "72px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #7c3aed 0%, #06b6d4 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "2rem",
                boxShadow: "0 0 24px rgba(124, 58, 237, 0.5)",
              }}
            >
              🎓
            </div>
            <div>
              <h1 style={{ fontSize: "1.8rem", marginBottom: "0.25rem", color: "#fff" }}>
                {session.user.name || "Student"}
              </h1>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                {session.user.email}
              </p>
              <div style={{ marginTop: "0.5rem" }}>
                <span className="badge badge-purple" style={{ fontSize: "0.75rem" }}>
                  Active Learner
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "0.75rem" }}>
            <Link href="/dashboard" className="btn btn-primary">
              Go to Dashboard
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="btn btn-secondary"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Stats Grid */}
        <h2 style={{ fontSize: "1.4rem", marginBottom: "1rem", color: "#fff" }}>
          Learning Statistics
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1.25rem",
            marginBottom: "2.5rem",
          }}
        >
          {statCards.map((stat, idx) => (
            <div
              key={idx}
              className="glass-card"
              style={{ padding: "1.5rem", display: "flex", alignItems: "center", gap: "1rem" }}
            >
              <div
                style={{
                  fontSize: "2rem",
                  width: "50px",
                  height: "50px",
                  borderRadius: "var(--radius-md)",
                  background: "rgba(255, 255, 255, 0.05)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {stat.icon}
              </div>
              <div>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#fff" }}>
                  {loading ? "..." : stat.value}
                </div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {stat.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Spaced Repetition Due Alert */}
        {stats.dueFlashcards > 0 && (
          <div
            className="glass-card"
            style={{
              padding: "1.5rem",
              background: "linear-gradient(145deg, rgba(245, 158, 11, 0.15) 0%, rgba(236, 72, 153, 0.1) 100%)",
              border: "1px solid rgba(245, 158, 11, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "1rem",
            }}
          >
            <div>
              <h3 style={{ fontSize: "1.1rem", color: "var(--brand-amber-light)", marginBottom: "0.25rem" }}>
                🔔 {stats.dueFlashcards} Flashcard{stats.dueFlashcards > 1 ? "s" : ""} Due for Review Today!
              </h3>
              <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                Keep your memory streak strong by completing today&apos;s SM-2 review queue.
              </p>
            </div>
            <Link href="/dashboard" className="btn btn-sm btn-primary">
              Review Now
            </Link>
          </div>
        )}
      </motion.div>
    </div>
  );
}
