"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface DocumentMeta {
  id: string;
  title: string;
}

interface CitationItem {
  id: string;
  docId: string;
  docTitle: string;
  page: number;
  chunkIndex: number;
  sectionHeading: string;
  text: string;
  score: number;
}

interface MessageItem {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: CitationItem[];
  mode?: string;
  createdAt?: string;
}

interface ChatTabProps {
  courseId: string;
  courseTitle: string;
  documents: DocumentMeta[];
}

export function ChatTab({ courseId, courseTitle, documents }: ChatTabProps) {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<string>("");
  const [mode, setMode] = useState<"explain-simply" | "in-depth" | "exam-style">("explain-simply");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<CitationItem | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  async function handleSendMessage(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!inputMessage.trim() || loading) return;

    const userText = inputMessage.trim();
    setInputMessage("");

    // Append user message immediately
    const userMsg: MessageItem = {
      role: "user",
      content: userText,
      mode,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          message: userText,
          mode,
          documentId: selectedDocId || undefined,
          sessionId: sessionId || undefined,
          topK: 4,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate tutor response");
      }

      if (data.sessionId && !sessionId) {
        setSessionId(data.sessionId);
      }

      const assistantMsg: MessageItem = {
        role: "assistant",
        content: data.answer,
        citations: data.citations || [],
        mode,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `⚠️ Error: ${err.message || "Failed to get answer. Please check connection."}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleStartNewChat() {
    setMessages([]);
    setSessionId(null);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* ── Control Bar: Document Scope & Mode Selector ─────────────────── */}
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
        {/* Mode Selector */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginRight: "0.25rem" }}>
            Tutor Mode:
          </span>
          <button
            type="button"
            onClick={() => setMode("explain-simply")}
            style={{
              padding: "0.4rem 0.85rem",
              borderRadius: "var(--radius-full)",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              border: mode === "explain-simply" ? "1px solid var(--brand-purple)" : "1px solid var(--border-subtle)",
              background: mode === "explain-simply" ? "rgba(124, 58, 237, 0.25)" : "transparent",
              color: mode === "explain-simply" ? "#fff" : "var(--text-secondary)",
            }}
          >
            👶 Explain Simply
          </button>

          <button
            type="button"
            onClick={() => setMode("in-depth")}
            style={{
              padding: "0.4rem 0.85rem",
              borderRadius: "var(--radius-full)",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              border: mode === "in-depth" ? "1px solid var(--brand-cyan)" : "1px solid var(--border-subtle)",
              background: mode === "in-depth" ? "rgba(6, 182, 212, 0.25)" : "transparent",
              color: mode === "in-depth" ? "#fff" : "var(--text-secondary)",
            }}
          >
            🔬 In-Depth
          </button>

          <button
            type="button"
            onClick={() => setMode("exam-style")}
            style={{
              padding: "0.4rem 0.85rem",
              borderRadius: "var(--radius-full)",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              border: mode === "exam-style" ? "1px solid var(--brand-green)" : "1px solid var(--border-subtle)",
              background: mode === "exam-style" ? "rgba(16, 185, 129, 0.25)" : "transparent",
              color: mode === "exam-style" ? "#fff" : "var(--text-secondary)",
            }}
          >
            📝 Exam-Style
          </button>
        </div>

        {/* Document Scoping Filter & New Chat */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          {documents.length > 1 && (
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="form-input"
              style={{ padding: "0.4rem 0.75rem", fontSize: "0.82rem", width: "auto" }}
            >
              <option value="">All Course Documents ({documents.length})</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          )}

          {messages.length > 0 && (
            <button
              onClick={handleStartNewChat}
              className="btn btn-sm btn-secondary"
              style={{ fontSize: "0.8rem", padding: "0.4rem 0.75rem" }}
            >
              + New Chat
            </button>
          )}
        </div>
      </div>

      {/* ── Chat Messages Container ─────────────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          minHeight: "440px",
          maxHeight: "600px",
          overflowY: "auto",
          padding: "1.75rem",
          display: "flex",
          flexDirection: "column",
          gap: "1.25rem",
        }}
      >
        {messages.length === 0 ? (
          <div style={{ textAlign: "center", padding: "4rem 1rem", margin: "auto" }}>
            <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>💬</div>
            <div style={{ marginBottom: "0.75rem" }}>
              <span className="badge badge-cyan" style={{ fontSize: "0.75rem" }}>
                🌍 Understands Natural Human Language &amp; Multiple Languages
              </span>
            </div>
            <h3 style={{ fontSize: "1.3rem", color: "#fff", marginBottom: "0.5rem" }}>
              Ask your AI Tutor about {courseTitle}
            </h3>
            <p style={{ color: "var(--text-secondary)", maxWidth: "520px", margin: "0 auto 1.5rem", fontSize: "0.9rem" }}>
              Ask in your own natural words, casual phrasing, or any language (English, Spanish, Hindi, French, etc.).
              The tutor finds the exact textbook passages and answers with verifiable citations.
            </p>

            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "center", flexWrap: "wrap" }}>
              <button
                onClick={() => {
                  setInputMessage("What are the main concepts covered in this material?");
                }}
                className="btn btn-sm btn-secondary"
                style={{ fontSize: "0.82rem" }}
              >
                💡 &quot;What are the main concepts?&quot;
              </button>
              <button
                onClick={() => {
                  setInputMessage("Can you explain how this works in simple everyday words?");
                }}
                className="btn btn-sm btn-secondary"
                style={{ fontSize: "0.82rem" }}
              >
                👶 &quot;Explain in simple words&quot;
              </button>
              <button
                onClick={() => {
                  setInputMessage("Give me a quick walkthrough of the core mechanism and why it matters.");
                }}
                className="btn btn-sm btn-secondary"
                style={{ fontSize: "0.82rem" }}
              >
                🔍 &quot;Core mechanism &amp; why it matters&quot;
              </button>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: isUser ? "flex-end" : "flex-start",
                }}
              >
                <div
                  style={{
                    maxWidth: "85%",
                    padding: "1rem 1.25rem",
                    borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                    background: isUser
                      ? "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)"
                      : "rgba(15, 15, 40, 0.9)",
                    border: isUser ? "none" : "1px solid var(--border-subtle)",
                    color: "#fff",
                    boxShadow: "0 4px 20px rgba(0, 0, 0, 0.2)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: isUser ? "#ddd6fe" : "var(--brand-cyan)", fontWeight: 600, marginBottom: "0.35rem" }}>
                    {isUser ? "You" : "AI Tutor"}
                  </div>

                  <div
                    style={{
                      fontSize: "0.95rem",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      color: isUser ? "#fff" : "var(--text-primary)",
                    }}
                  >
                    {msg.content}
                  </div>

                  {/* Source Citations */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div style={{ marginTop: "1rem", paddingTop: "0.75rem", borderTop: "1px solid rgba(255, 255, 255, 0.1)" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--brand-cyan)", fontWeight: 700, marginBottom: "0.5rem" }}>
                        📑 VERIFIED SOURCE CITATIONS:
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                        {msg.citations.map((c, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => setActiveCitation(c)}
                            style={{
                              padding: "0.3rem 0.65rem",
                              borderRadius: "6px",
                              fontSize: "0.75rem",
                              background: "rgba(6, 182, 212, 0.12)",
                              border: "1px solid rgba(6, 182, 212, 0.35)",
                              color: "var(--brand-cyan-light)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.35rem",
                            }}
                            title="Click to view original source excerpt"
                          >
                            <span>📖</span>
                            <span>{c.docTitle} (p. {c.page})</span>
                            <span style={{ opacity: 0.7 }}>• {Math.round(c.score * 100)}%</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", color: "var(--brand-cyan)" }}>
            <span className="spinner" />
            <span style={{ fontSize: "0.88rem" }}>Consulting course materials & generating grounded answer...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Input Box ───────────────────────────────────────────────────── */}
      <form onSubmit={handleSendMessage} style={{ display: "flex", gap: "0.75rem" }}>
        <input
          type="text"
          className="form-input"
          placeholder={
            documents.length === 0
              ? "Upload a document first to start chatting..."
              : `Ask a question about ${courseTitle}...`
          }
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          disabled={documents.length === 0 || loading}
          style={{ flex: 1, padding: "0.85rem 1.25rem", fontSize: "0.95rem" }}
        />

        <button
          type="submit"
          className="btn btn-primary"
          disabled={!inputMessage.trim() || loading || documents.length === 0}
          style={{ padding: "0.85rem 1.75rem" }}
        >
          {loading ? "Thinking..." : "Send →"}
        </button>
      </form>

      {/* ── Citation Inspection Modal ────────────────────────────────────── */}
      <AnimatePresence>
        {activeCitation && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              backdropFilter: "blur(6px)",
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
                maxWidth: "600px",
                padding: "2rem",
                background: "var(--bg-secondary)",
                border: "1px solid var(--border-cyan)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1rem" }}>
                <div>
                  <span className="badge badge-cyan" style={{ fontSize: "0.75rem", marginBottom: "0.4rem" }}>
                    Verified Grounded Source Passage
                  </span>
                  <h3 style={{ fontSize: "1.2rem", color: "#fff" }}>
                    {activeCitation.docTitle} — Page {activeCitation.page}
                  </h3>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Section: {activeCitation.sectionHeading} • Cosine Match: {Math.round(activeCitation.score * 100)}%
                  </div>
                </div>

                <button
                  onClick={() => setActiveCitation(null)}
                  style={{ background: "transparent", border: "none", color: "var(--text-secondary)", fontSize: "1.2rem", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>

              <div
                style={{
                  padding: "1.25rem",
                  borderRadius: "var(--radius-md)",
                  background: "rgba(0, 0, 0, 0.4)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "0.92rem",
                  lineHeight: 1.6,
                  color: "var(--text-primary)",
                  maxHeight: "300px",
                  overflowY: "auto",
                  whiteSpace: "pre-wrap",
                }}
              >
                {activeCitation.text}
              </div>

              <div style={{ marginTop: "1.5rem", display: "flex", justifyContent: "flex-end" }}>
                <button
                  onClick={() => setActiveCitation(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Close Passage
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
