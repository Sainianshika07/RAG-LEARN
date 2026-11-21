"use client";

import { useState } from "react";
import { motion } from "framer-motion";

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
  createdAt: string;
}

interface DocumentsTabProps {
  courseId: string;
  documents: DocumentItem[];
  onRefresh: () => Promise<void>;
}

export function DocumentsTab({ courseId, documents, onRefresh }: DocumentsTabProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [uploadError, setUploadError] = useState<string>("");
  const [reindexingId, setReindexingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadError("");
    setUploadProgress("Reading and uploading document...");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("courseId", courseId);

    try {
      setUploadProgress("Parsing text, extracting pages & section headings...");
      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to process document");
      }

      setUploadProgress("Embedding chunks with Gemini and indexing in Pinecone...");
      await onRefresh();
      setUploadProgress("Success! Document indexed and ready.");
      setTimeout(() => {
        setUploadProgress("");
        setUploading(false);
      }, 1500);
    } catch (err: any) {
      setUploadError(err.message || "Failed to upload document");
      setUploading(false);
      setUploadProgress("");
    } finally {
      e.target.value = "";
    }
  }

  async function handleDelete(docId: string, title: string) {
    if (!confirm(`Are you sure you want to delete "${title}"?`)) return;

    try {
      setDeletingId(docId);
      const res = await fetch(`/api/documents?id=${docId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Failed to delete document");
      }
      await onRefresh();
    } catch (err: any) {
      alert(err.message || "Could not delete document");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleReindex(docId: string) {
    try {
      setReindexingId(docId);
      const res = await fetch("/api/documents", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: docId }),
      });
      if (!res.ok) {
        throw new Error("Failed to re-index document");
      }
      await onRefresh();
      alert("Document re-indexed successfully!");
    } catch (err: any) {
      alert(err.message || "Failed to re-index");
    } finally {
      setReindexingId(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      {/* ── Upload Area ─────────────────────────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: "2rem",
          border: "2px dashed var(--border-accent)",
          background: "linear-gradient(145deg, rgba(124,58,237,0.06) 0%, rgba(6,182,212,0.03) 100%)",
          textAlign: "center",
          position: "relative",
        }}
      >
        <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>📄</div>
        <h3 style={{ fontSize: "1.25rem", color: "#fff", marginBottom: "0.5rem" }}>
          Upload Course Material
        </h3>
        <p style={{ color: "var(--text-secondary)", maxWidth: "520px", margin: "0 auto 1.5rem", fontSize: "0.9rem" }}>
          Upload PDF textbooks, lecture slides, or plain text notes (max 10MB).
          The engine extracts pages, creates ~800 token semantic chunks, and indexes them into your course namespace.
        </p>

        <label
          className="btn btn-primary"
          style={{
            cursor: uploading ? "not-allowed" : "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          {uploading ? (
            <>
              <span className="spinner" /> Processing...
            </>
          ) : (
            <>
              <span>📤</span> Choose PDF or TXT
            </>
          )}
          <input
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={handleFileUpload}
            disabled={uploading}
            style={{ display: "none" }}
          />
        </label>

        {uploadProgress && (
          <div
            style={{
              marginTop: "1.25rem",
              padding: "0.75rem 1rem",
              borderRadius: "var(--radius-md)",
              background: "rgba(6, 182, 212, 0.15)",
              color: "var(--brand-cyan-light)",
              fontSize: "0.88rem",
              fontWeight: 500,
              display: "inline-block",
            }}
          >
            ⚡ {uploadProgress}
          </div>
        )}

        {uploadError && (
          <div className="alert alert-error" style={{ marginTop: "1.25rem", maxWidth: "600px", margin: "1.25rem auto 0" }}>
            ⚠️ {uploadError}
          </div>
        )}
      </div>

      {/* ── Document List ───────────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: "2rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <div>
            <h3 style={{ fontSize: "1.25rem", color: "#fff", marginBottom: "0.25rem" }}>
              Uploaded Course Documents ({documents.length})
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
              All documents are isolated to your user account and this course.
            </p>
          </div>
        </div>

        {documents.length === 0 ? (
          <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>📚</div>
            <h4 style={{ fontSize: "1.1rem", color: "#fff", marginBottom: "0.5rem" }}>
              No documents uploaded yet
            </h4>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
              Upload your first PDF or note file above to activate the AI Tutor, quizzes, and summaries.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {documents.map((doc) => (
              <motion.div
                key={doc.id}
                whileHover={{ scale: 1.005 }}
                className="glass-card"
                style={{
                  padding: "1.25rem 1.5rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "1rem",
                  background: "rgba(255, 255, 255, 0.02)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  <div
                    style={{
                      fontSize: "2rem",
                      width: "48px",
                      height: "48px",
                      borderRadius: "12px",
                      background: "rgba(255, 255, 255, 0.05)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {doc.fileType === "pdf" ? "📕" : "📄"}
                  </div>

                  <div>
                    <h4 style={{ fontSize: "1.05rem", color: "#fff", marginBottom: "0.25rem" }}>
                      {doc.title}
                    </h4>
                    <div style={{ display: "flex", gap: "0.6rem", fontSize: "0.8rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                      <span>{doc.pageCount} page{doc.pageCount > 1 ? "s" : ""}</span>
                      <span>•</span>
                      <span>{doc.chunkCount} semantic chunks (~800 tokens)</span>
                      <span>•</span>
                      <span>{(doc.fileSize / 1024).toFixed(1)} KB</span>
                      <span>•</span>
                      <span>Uploaded {new Date(doc.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                  <span
                    className={`badge ${
                      doc.status === "ready"
                        ? "badge-green"
                        : doc.status === "failed"
                        ? "badge-pink"
                        : "badge-amber"
                    }`}
                    style={{ fontSize: "0.78rem" }}
                  >
                    {doc.status === "ready" ? "✓ Ready for RAG" : doc.status}
                  </span>

                  <button
                    onClick={() => handleReindex(doc.id)}
                    disabled={reindexingId === doc.id}
                    className="btn btn-sm btn-secondary"
                    title="Re-embed and re-index vectors in Pinecone"
                    style={{ fontSize: "0.78rem", padding: "0.35rem 0.75rem" }}
                  >
                    {reindexingId === doc.id ? "Re-indexing..." : "🔄 Re-index"}
                  </button>

                  <button
                    onClick={() => handleDelete(doc.id, doc.title)}
                    disabled={deletingId === doc.id}
                    className="btn btn-sm btn-secondary"
                    title="Delete document and clear vectors"
                    style={{ fontSize: "0.78rem", padding: "0.35rem 0.75rem", color: "#f43f5e" }}
                  >
                    {deletingId === doc.id ? "Deleting..." : "🗑️ Delete"}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
