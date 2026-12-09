"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

interface DocumentMeta {
  id: string;
  title: string;
  status: string;
  pageCount: number;
  chunkCount: number;
}

interface CourseItem {
  id: string;
  title: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  createdAt: string;
  updatedAt: string;
  documents: DocumentMeta[];
  dueFlashcards: number;
  _count: {
    documents: number;
    quizzes: number;
    flashcards: number;
    chatSessions: number;
  };
}

const AVAILABLE_ICONS = ["📚", "💻", "🔬", "🧠", "⚖️", "📈", "🩺", "🎨", "🌍", "📐", "⚙️", "🚀"];
const AVAILABLE_COLORS = ["#7c3aed", "#06b6d4", "#f59e0b", "#10b981", "#ec4899", "#3b82f6"];

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newColor, setNewColor] = useState("#7c3aed");
  const [newIcon, setNewIcon] = useState("📚");
  const [formError, setFormError] = useState("");

  async function fetchCourses() {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/courses");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to load courses");
      }
      setCourses(data.courses || []);
    } catch (err: any) {
      setError(err.message || "Failed to load courses");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session?.user) {
      fetchCourses();
    }
  }, [session]);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!newTitle.trim()) {
      setFormError("Course title is required");
      return;
    }

    try {
      setCreating(true);
      const res = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          description: newDescription,
          color: newColor,
          icon: newIcon,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create course");
      }

      setNewTitle("");
      setNewDescription("");
      setIsModalOpen(false);
      await fetchCourses();
    } catch (err: any) {
      setFormError(err.message || "Failed to create course");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteCourse(id: string, title: string) {
    if (!confirm(`Are you sure you want to delete "${title}" and all its documents, quizzes, and flashcards?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/courses/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Failed to delete course");
      }
      setCourses((prev) => prev.filter((c) => c.id !== id));
    } catch (err: any) {
      alert(err.message || "Could not delete course");
    }
  }

  if (status === "loading") {
    return (
      <div className="container" style={{ padding: "5rem 0", textAlign: "center" }}>
        <div className="spinner" style={{ margin: "0 auto 1.5rem" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading your courses...</p>
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div className="container" style={{ padding: "5rem 0", textAlign: "center" }}>
        <h2>Welcome to RAG Learning Platform</h2>
        <p style={{ margin: "1rem 0", color: "var(--text-secondary)" }}>
          Please sign in to access your courses and study materials.
        </p>
        <Link href="/login" className="btn btn-primary">
          Sign In
        </Link>
      </div>
    );
  }

  // Summary counts
  const totalDocs = courses.reduce((acc, c) => acc + (c._count?.documents || 0), 0);
  const totalQuizzes = courses.reduce((acc, c) => acc + (c._count?.quizzes || 0), 0);
  const totalDueCards = courses.reduce((acc, c) => acc + (c.dueFlashcards || 0), 0);

  return (
    <div className="container" style={{ padding: "3rem 1.5rem 6rem" }}>
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1.5rem",
          marginBottom: "2.5rem",
        }}
      >
        <div>
          <h1 style={{ fontSize: "2.2rem", color: "#fff", marginBottom: "0.25rem" }}>
            My Courses & Subjects
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
            Upload textbooks, research notes, and lecture slides. Learn with grounded AI.
          </p>
        </div>

        <button
          id="btn-create-course"
          onClick={() => setIsModalOpen(true)}
          className="btn btn-primary"
          style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}
        >
          <span style={{ fontSize: "1.1rem" }}>+</span> New Course
        </button>
      </div>

      {/* ── Overview Metrics ──────────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "1.25rem",
          marginBottom: "3rem",
        }}
      >
        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
            Enrolled Subjects
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#fff" }}>
            {courses.length}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
            Indexed Documents
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--brand-cyan)" }}>
            {totalDocs}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
            Generated Quizzes
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--brand-green)" }}>
            {totalQuizzes}
          </div>
        </div>

        <div
          className="glass-card"
          style={{
            padding: "1.5rem",
            border: totalDueCards > 0 ? "1px solid rgba(245, 158, 11, 0.4)" : "1px solid var(--border-subtle)",
            background: totalDueCards > 0 ? "rgba(245, 158, 11, 0.08)" : "var(--bg-card)",
          }}
        >
          <div style={{ fontSize: "0.85rem", color: totalDueCards > 0 ? "var(--brand-amber-light)" : "var(--text-secondary)", marginBottom: "0.4rem" }}>
            Flashcards Due Today
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: totalDueCards > 0 ? "var(--brand-amber-light)" : "#fff" }}>
            {totalDueCards}
          </div>
        </div>
      </div>

      {/* ── Courses Grid ──────────────────────────────────────────────────── */}
      {error && (
        <div className="alert alert-error" style={{ marginBottom: "2rem" }}>
          ⚠️ {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card skeleton" style={{ height: "220px" }} />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div
          className="glass-card"
          style={{
            padding: "4rem 2rem",
            textAlign: "center",
            maxWidth: "540px",
            margin: "0 auto",
          }}
        >
          <div style={{ fontSize: "3.5rem", marginBottom: "1rem" }}>📚</div>
          <h3 style={{ fontSize: "1.5rem", marginBottom: "0.5rem", color: "#fff" }}>
            No courses yet
          </h3>
          <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem", fontSize: "0.95rem" }}>
            Create your first course to upload textbooks, notes, and lecture slides.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="btn btn-primary"
            style={{ padding: "0.75rem 1.75rem" }}
          >
            Create Your First Course
          </button>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "1.5rem",
          }}
        >
          {courses.map((course) => {
            const courseColor = course.color || "#7c3aed";
            return (
              <motion.div
                key={course.id}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="glass-card"
                style={{
                  padding: "1.75rem",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  position: "relative",
                  borderLeft: `4px solid ${courseColor}`,
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <span
                        style={{
                          fontSize: "1.8rem",
                          width: "48px",
                          height: "48px",
                          borderRadius: "12px",
                          background: "rgba(255, 255, 255, 0.05)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {course.icon || "📚"}
                      </span>
                      <div>
                        <h3 style={{ fontSize: "1.25rem", color: "#fff" }}>{course.title}</h3>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          {course._count.documents} doc{course._count.documents === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteCourse(course.id, course.title)}
                      title="Delete Course"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--text-muted)",
                        cursor: "pointer",
                        padding: "0.25rem 0.5rem",
                        borderRadius: "4px",
                        fontSize: "0.9rem",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = "#f43f5e")}
                      onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
                    >
                      🗑️
                    </button>
                  </div>

                  {course.description && (
                    <p
                      style={{
                        fontSize: "0.88rem",
                        color: "var(--text-secondary)",
                        marginBottom: "1.25rem",
                        lineHeight: 1.5,
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {course.description}
                    </p>
                  )}

                  {/* Feature Badges */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
                    <span className="badge badge-purple" style={{ fontSize: "0.75rem" }}>
                      📝 {course._count.quizzes} Quizzes
                    </span>
                    <span className="badge badge-cyan" style={{ fontSize: "0.75rem" }}>
                      🧠 {course._count.flashcards} Cards
                    </span>
                    {course.dueFlashcards > 0 && (
                      <span className="badge badge-amber" style={{ fontSize: "0.75rem" }}>
                        🔔 {course.dueFlashcards} Due
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: "1rem",
                    borderTop: "1px solid var(--border-subtle)",
                  }}
                >
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Pinecone Isolated
                  </span>
                  <Link
                    href={`/courses/${course.id}`}
                    className="btn btn-sm btn-primary"
                    style={{ padding: "0.45rem 1rem" }}
                  >
                    Open Course →
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── Create Course Modal ───────────────────────────────────────────── */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.75)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "1rem",
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="glass-card"
              style={{
                width: "100%",
                maxWidth: "480px",
                padding: "2rem",
                background: "var(--bg-secondary)",
                border: "1px solid var(--border-accent)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "1.4rem", color: "#fff" }}>Create New Course</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  style={{ background: "transparent", border: "none", color: "var(--text-secondary)", fontSize: "1.2rem", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>

              {formError && (
                <div className="alert alert-error" style={{ marginBottom: "1rem" }}>
                  ⚠️ {formError}
                </div>
              )}

              <form onSubmit={handleCreateCourse} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div className="form-group">
                  <label className="form-label">Course Title *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Operating Systems, CS 101, Organic Chemistry"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description (Optional)</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="Brief description or goals for this course..."
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                  />
                </div>

                {/* Icon Selection */}
                <div className="form-group">
                  <label className="form-label">Icon</label>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    {AVAILABLE_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setNewIcon(ic)}
                        style={{
                          fontSize: "1.3rem",
                          padding: "0.4rem 0.6rem",
                          borderRadius: "8px",
                          border: newIcon === ic ? "2px solid var(--brand-purple)" : "1px solid var(--border-subtle)",
                          background: newIcon === ic ? "rgba(124, 58, 237, 0.2)" : "rgba(255, 255, 255, 0.05)",
                          cursor: "pointer",
                        }}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color Selection */}
                <div className="form-group">
                  <label className="form-label">Accent Color</label>
                  <div style={{ display: "flex", gap: "0.75rem" }}>
                    {AVAILABLE_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setNewColor(col)}
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "50%",
                          background: col,
                          border: newColor === col ? "3px solid #fff" : "none",
                          cursor: "pointer",
                          transform: newColor === col ? "scale(1.15)" : "scale(1)",
                          transition: "all 0.2s ease",
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="btn btn-secondary"
                    style={{ flex: 1 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={creating}
                    style={{ flex: 1 }}
                  >
                    {creating ? "Creating..." : "Create Course"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
