"use client";

import { use, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { DocumentsTab } from "@/components/course/DocumentsTab";
import { ChatTab } from "@/components/course/ChatTab";
import { SummariesTab } from "@/components/course/SummariesTab";
import { QuizzesTab } from "@/components/course/QuizzesTab";
import { FlashcardsTab } from "@/components/course/FlashcardsTab";
import { ProgressTab } from "@/components/course/ProgressTab";

interface DocumentItem {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  pageCount: number;
  chunkCount: number;
  status: string;
  errorMessage?: string | null;
  summary?: string | null;
  keyPoints?: string | null;
  createdAt: string;
}

interface CourseDetails {
  id: string;
  title: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  documents: DocumentItem[];
  quizzes: any[];
  dueFlashcards: number;
  studyPlans: any[];
  _count: {
    documents: number;
    quizzes: number;
    flashcards: number;
    chatSessions: number;
  };
}

type TabType = "documents" | "chat" | "summaries" | "quizzes" | "flashcards" | "progress";

export default function CourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data: session, status: authStatus } = useSession();
  const [course, setCourse] = useState<CourseDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<TabType>("documents");

  async function loadCourse() {
    try {
      setLoading(true);
      const res = await fetch(`/api/courses/${id}`);
      if (!res.ok) {
        if (res.status === 404) throw new Error("Course not found");
        throw new Error("Failed to load course details");
      }
      const data = await res.json();
      setCourse(data.course);
    } catch (err: any) {
      setError(err.message || "Failed to load course");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session?.user && id) {
      loadCourse();
    }
  }, [session, id]);

  if (authStatus === "loading" || loading) {
    return (
      <div className="container" style={{ padding: "5rem 0", textAlign: "center" }}>
        <div className="spinner" style={{ margin: "0 auto 1.5rem" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading course materials...</p>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="container" style={{ padding: "5rem 0", textAlign: "center" }}>
        <h2 style={{ color: "#f43f5e", marginBottom: "1rem" }}>⚠️ {error || "Course Not Found"}</h2>
        <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
          This course might have been removed or you do not have permission to view it.
        </p>
        <Link href="/dashboard" className="btn btn-secondary">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  const tabs: { key: TabType; label: string; icon: string; count?: number }[] = [
    { key: "documents", label: "Documents", icon: "📄", count: course.documents.length },
    { key: "chat", label: "AI Tutor Chat", icon: "💬" },
    { key: "summaries", label: "Summaries", icon: "📖" },
    { key: "quizzes", label: "Quizzes", icon: "📝", count: course._count.quizzes },
    { key: "flashcards", label: "Flashcards", icon: "🧠", count: course.dueFlashcards > 0 ? course.dueFlashcards : undefined },
    { key: "progress", label: "Progress & Plan", icon: "📊" },
  ];

  const docMetas = course.documents.map((d) => ({
    id: d.id,
    title: d.title,
    chunkCount: d.chunkCount,
    status: d.status,
  }));

  return (
    <div className="container" style={{ padding: "2.5rem 1.5rem 6rem" }}>
      {/* ── Breadcrumb & Back ────────────────────────────────────────────── */}
      <div style={{ marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <Link
          href="/dashboard"
          style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: "0.88rem" }}
        >
          ← Dashboard
        </Link>
        <span style={{ color: "var(--text-muted)" }}>/</span>
        <span style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>{course.title}</span>
      </div>

      {/* ── Course Header ────────────────────────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: "2rem 2.5rem",
          marginBottom: "2rem",
          borderLeft: `5px solid ${course.color || "var(--brand-purple)"}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1.5rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }}>
          <div
            style={{
              width: "60px",
              height: "60px",
              borderRadius: "16px",
              background: "rgba(255, 255, 255, 0.05)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "2.2rem",
              boxShadow: "0 0 20px rgba(0, 0, 0, 0.3)",
            }}
          >
            {course.icon || "📚"}
          </div>
          <div>
            <h1 style={{ fontSize: "1.9rem", color: "#fff", marginBottom: "0.25rem" }}>
              {course.title}
            </h1>
            {course.description ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                {course.description}
              </p>
            ) : (
              <p style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>
                Grounded Learning &amp; Spaced Repetition Platform
              </p>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Course Documents</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#fff" }}>
              {course.documents.length}
            </div>
          </div>
          {course.dueFlashcards > 0 && (
            <span className="badge badge-amber" style={{ padding: "0.4rem 0.8rem" }}>
              🔔 {course.dueFlashcards} Cards Due
            </span>
          )}
        </div>
      </div>

      {/* ── Tabs Navigation ──────────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          borderBottom: "1px solid var(--border-subtle)",
          paddingBottom: "0.5rem",
          marginBottom: "2rem",
          overflowX: "auto",
        }}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                padding: "0.65rem 1.25rem",
                borderRadius: "var(--radius-md)",
                border: "none",
                background: isActive ? "rgba(124, 58, 237, 0.2)" : "transparent",
                color: isActive ? "#fff" : "var(--text-secondary)",
                fontWeight: isActive ? 600 : 500,
                fontSize: "0.92rem",
                cursor: "pointer",
                transition: "all 0.2s ease",
                whiteSpace: "nowrap",
                borderBottom: isActive ? "2px solid var(--brand-purple)" : "2px solid transparent",
              }}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  style={{
                    fontSize: "0.72rem",
                    padding: "0.15rem 0.5rem",
                    borderRadius: "10px",
                    background: isActive ? "var(--brand-purple)" : "rgba(255, 255, 255, 0.1)",
                    color: "#fff",
                    fontWeight: 700,
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Tab Content Panels ───────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === "documents" && (
            <DocumentsTab
              courseId={course.id}
              documents={course.documents}
              onRefresh={loadCourse}
            />
          )}

          {activeTab === "chat" && (
            <ChatTab
              courseId={course.id}
              courseTitle={course.title}
              documents={docMetas}
            />
          )}

          {activeTab === "summaries" && (
            <SummariesTab
              courseId={course.id}
              courseTitle={course.title}
              documents={docMetas}
            />
          )}

          {activeTab === "quizzes" && (
            <QuizzesTab
              courseId={course.id}
              courseTitle={course.title}
              documents={docMetas}
            />
          )}

          {activeTab === "flashcards" && (
            <FlashcardsTab
              courseId={course.id}
              courseTitle={course.title}
              documents={docMetas}
            />
          )}

          {activeTab === "progress" && (
            <ProgressTab
              courseId={course.id}
              courseTitle={course.title}
              documents={docMetas}
              onStartTargetedQuiz={() => setActiveTab("quizzes")}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
