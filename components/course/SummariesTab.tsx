"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface DocumentMeta {
  id: string;
  title: string;
  chunkCount?: number;
  status?: string;
}

interface SummaryData {
  summary: string;
  keyPoints: string[];
  topics?: { topic: string; overview: string; citation?: string }[];
  cached?: boolean;
  documentTitle?: string;
}

interface SummariesTabProps {
  courseId: string;
  courseTitle: string;
  documents: DocumentMeta[];
}

export function SummariesTab({ courseId, courseTitle, documents }: SummariesTabProps) {
  const readableDoc = documents.find((d) => (d.chunkCount ?? 1) > 0) || documents[0];
  const [selectedDocId, setSelectedDocId] = useState<string>(readableDoc?.id || "");
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function fetchSummary(forceRefresh = false) {
    if (documents.length === 0) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          documentId: selectedDocId || undefined,
          type: "document",
          forceRefresh,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate summary");
      }

      setSummaryData(data);
    } catch (err: any) {
      setError(err.message || "Failed to generate summary");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (documents.length > 0) {
      fetchSummary(false);
    }
  }, [selectedDocId]);

  if (documents.length === 0) {
    return (
      <div className="glass-card" style={{ padding: "3rem 1.5rem", textAlign: "center" }}>
        <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>📖</div>
        <h3 style={{ fontSize: "1.2rem", color: "#fff", marginBottom: "0.5rem" }}>
          No documents available
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
          Please upload lecture notes or textbook chapters in the Documents tab first.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      {/* ── Control Bar ─────────────────────────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: "1.25rem 1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <label style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>Select Material:</label>
          <select
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="form-input"
            style={{ width: "auto", padding: "0.4rem 0.75rem", fontSize: "0.85rem" }}
          >
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => fetchSummary(true)}
          disabled={loading}
          className="btn btn-sm btn-primary"
          style={{ fontSize: "0.85rem", padding: "0.45rem 1rem" }}
        >
          {loading ? (
            <>
              <span className="spinner" /> Analyzing...
            </>
          ) : (
            "🔄 Regenerate Summary"
          )}
        </button>
      </div>

      {error && (
        <div className="alert alert-error">⚠️ {error}</div>
      )}

      {loading && !summaryData && (
        <div className="glass-card" style={{ padding: "4rem 2rem", textAlign: "center" }}>
          <div className="spinner" style={{ margin: "0 auto 1.5rem" }} />
          <h4 style={{ color: "#fff", marginBottom: "0.5rem" }}>Reading & Synthesizing Text...</h4>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>
            Extracting core principles, theorems, and key takeaways strictly from source pages.
          </p>
        </div>
      )}

      {summaryData && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}
        >
          {/* Executive Summary */}
          <div className="glass-card" style={{ padding: "2rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>
                📑 Executive Summary: {summaryData.documentTitle || courseTitle}
              </h3>
              {summaryData.cached && (
                <span className="badge badge-purple" style={{ fontSize: "0.75rem" }}>
                  Cached Revision
                </span>
              )}
            </div>

            <div
              style={{
                fontSize: "0.95rem",
                lineHeight: 1.7,
                color: "var(--text-primary)",
                whiteSpace: "pre-wrap",
              }}
            >
              {summaryData.summary}
            </div>
          </div>

          {/* High-Yield Key Points Sheet */}
          {summaryData.keyPoints && summaryData.keyPoints.length > 0 && (
            <div className="glass-card" style={{ padding: "2rem" }}>
              <div style={{ marginBottom: "1.25rem" }}>
                <span className="badge badge-cyan" style={{ fontSize: "0.75rem", marginBottom: "0.3rem" }}>
                  Revision Sheet
                </span>
                <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>
                  ⭐ High-Yield Key Takeaways
                </h3>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {summaryData.keyPoints.map((point, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: "1rem 1.25rem",
                      borderRadius: "var(--radius-md)",
                      background: "rgba(255, 255, 255, 0.03)",
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "0.75rem",
                    }}
                  >
                    <span style={{ color: "var(--brand-cyan)", fontWeight: 800, fontSize: "1rem" }}>
                      #{idx + 1}
                    </span>
                    <span style={{ fontSize: "0.92rem", lineHeight: 1.6, color: "var(--text-primary)" }}>
                      {point}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Topics Breakdown */}
          {summaryData.topics && summaryData.topics.length > 0 && (
            <div className="glass-card" style={{ padding: "2rem" }}>
              <h3 style={{ fontSize: "1.3rem", color: "#fff", marginBottom: "1.25rem" }}>
                📚 Concept & Topic Breakdown
              </h3>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "1.25rem",
                }}
              >
                {summaryData.topics.map((t, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: "1.25rem",
                      borderRadius: "var(--radius-md)",
                      background: "rgba(255, 255, 255, 0.02)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <h4 style={{ fontSize: "1.05rem", color: "#fff", marginBottom: "0.5rem" }}>
                      {t.topic}
                    </h4>
                    <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: "0.75rem" }}>
                      {t.overview}
                    </p>
                    {t.citation && (
                      <span className="badge badge-purple" style={{ fontSize: "0.72rem" }}>
                        Source: {t.citation}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
