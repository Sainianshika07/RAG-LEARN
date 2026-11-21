"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SM2Rating } from "@/lib/rag/sm2";

interface DocumentMeta {
  id: string;
  title: string;
}

interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  topic?: string | null;
  sourceCitation?: string | null;
  easeFactor: number;
  interval: number;
  repetitions: number;
  nextReviewAt: string;
}

interface FlashcardsTabProps {
  courseId: string;
  courseTitle: string;
  documents: DocumentMeta[];
}

export function FlashcardsTab({ courseId, courseTitle, documents }: FlashcardsTabProps) {
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [dueCards, setDueCards] = useState<FlashcardItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [dueCount, setDueCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Review session state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);

  // Generation state
  const [isGenModalOpen, setIsGenModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [cardCount, setCardCount] = useState(6);
  const [genError, setGenError] = useState("");

  async function loadCards() {
    try {
      setLoading(true);
      const res = await fetch(`/api/flashcards?courseId=${courseId}`);
      if (res.ok) {
        const data = await res.json();
        setCards(data.flashcards || []);
        setTotalCount(data.totalCount || 0);
        setDueCount(data.dueCount || 0);

        const now = new Date();
        const due = (data.flashcards || []).filter(
          (c: FlashcardItem) => new Date(c.nextReviewAt) <= now
        );
        setDueCards(due);
      }
    } catch (err) {
      console.error("Failed to load flashcards:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCards();
  }, [courseId]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenError("");
    setGenerating(true);

    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          courseId,
          count: cardCount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate flashcards");
      }

      setIsGenModalOpen(false);
      await loadCards();
      setReviewMode(true);
      setCurrentIndex(0);
      setIsFlipped(false);
    } catch (err: any) {
      setGenError(err.message || "Failed to generate flashcards");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRate(rating: SM2Rating) {
    const activeCards = dueCards.length > 0 ? dueCards : cards;
    const currentCard = activeCards[currentIndex];
    if (!currentCard || submittingRating) return;

    setSubmittingRating(true);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          flashcardId: currentCard.id,
          rating,
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to record review");
      }

      // Next card
      setIsFlipped(false);
      if (currentIndex + 1 < activeCards.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        // Completed queue!
        await loadCards();
        setReviewMode(false);
        setCurrentIndex(0);
      }
    } catch (err: any) {
      alert(err.message || "Could not save review rating");
    } finally {
      setSubmittingRating(false);
    }
  }

  const reviewQueue = dueCards.length > 0 ? dueCards : cards;
  const currentCard = reviewQueue[currentIndex];

  let citationObj = null;
  if (currentCard?.sourceCitation) {
    try {
      citationObj = JSON.parse(currentCard.sourceCitation);
    } catch {}
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      {/* ── Metric Header ───────────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "1.25rem",
        }}
      >
        <div className="glass-card" style={{ padding: "1.25rem 1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.25rem" }}>
            Cards Due for SM-2 Review
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: dueCount > 0 ? "var(--brand-amber)" : "var(--brand-green)" }}>
            {dueCount}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.25rem 1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.25rem" }}>
            Total Course Flashcards
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#fff" }}>
            {totalCount}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.25rem 1.5rem", display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
          <button
            onClick={() => setIsGenModalOpen(true)}
            disabled={documents.length === 0}
            className="btn btn-primary"
            style={{ fontSize: "0.88rem" }}
          >
            + Auto-Generate Cards
          </button>
        </div>
      </div>

      {/* ── Flashcard Review Mode ────────────────────────────────────────── */}
      {reviewMode && currentCard ? (
        <div style={{ maxWidth: "620px", margin: "0 auto", width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              Card {currentIndex + 1} of {reviewQueue.length}
            </span>
            <button
              onClick={() => setReviewMode(false)}
              className="btn btn-sm btn-secondary"
              style={{ fontSize: "0.78rem" }}
            >
              Exit Review
            </button>
          </div>

          {/* Interactive Card */}
          <motion.div
            onClick={() => setIsFlipped(!isFlipped)}
            whileHover={{ scale: 1.01 }}
            className="glass-card"
            style={{
              minHeight: "300px",
              padding: "2.5rem 2rem",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              cursor: "pointer",
              position: "relative",
              border: isFlipped ? "1px solid var(--border-cyan)" : "1px solid var(--border-accent)",
              background: isFlipped
                ? "linear-gradient(145deg, rgba(6,182,212,0.1) 0%, rgba(15,15,40,0.95) 100%)"
                : "linear-gradient(145deg, rgba(124,58,237,0.1) 0%, rgba(15,15,40,0.95) 100%)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                <span className="badge badge-purple" style={{ fontSize: "0.75rem" }}>
                  {isFlipped ? "Answer & Citation" : "Prompt / Question"}
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Click to flip 🔄
                </span>
              </div>

              <div
                style={{
                  fontSize: "1.25rem",
                  lineHeight: 1.6,
                  color: "#fff",
                  fontWeight: 600,
                  textAlign: "center",
                  marginTop: "1.5rem",
                }}
              >
                {isFlipped ? currentCard.back : currentCard.front}
              </div>
            </div>

            {/* Citation on Back */}
            {isFlipped && citationObj && (
              <div
                style={{
                  marginTop: "1.5rem",
                  padding: "0.75rem 1rem",
                  borderRadius: "var(--radius-sm)",
                  background: "rgba(0, 0, 0, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  fontSize: "0.78rem",
                  color: "var(--brand-cyan-light)",
                }}
              >
                📖 <strong>Source Citation:</strong> {citationObj.docTitle} (Page {citationObj.page})
                {citationObj.excerpt && <p style={{ marginTop: "0.25rem", fontStyle: "italic", color: "var(--text-muted)" }}>&quot;{citationObj.excerpt}&quot;</p>}
              </div>
            )}
          </motion.div>

          {/* SM-2 Rating Buttons (Shown when flipped) */}
          <div style={{ marginTop: "1.5rem" }}>
            {isFlipped ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.75rem" }}>
                <button
                  type="button"
                  onClick={() => handleRate("again")}
                  disabled={submittingRating}
                  style={{
                    padding: "0.75rem 0.5rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(244, 63, 94, 0.15)",
                    border: "1px solid rgba(244, 63, 94, 0.4)",
                    color: "#fb7185",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    textAlign: "center",
                  }}
                >
                  <div>Again</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.8 }}>1 day</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate("hard")}
                  disabled={submittingRating}
                  style={{
                    padding: "0.75rem 0.5rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(245, 158, 11, 0.15)",
                    border: "1px solid rgba(245, 158, 11, 0.4)",
                    color: "#fcd34d",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    textAlign: "center",
                  }}
                >
                  <div>Hard</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.8 }}>1 day</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate("good")}
                  disabled={submittingRating}
                  style={{
                    padding: "0.75rem 0.5rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(16, 185, 129, 0.15)",
                    border: "1px solid rgba(16, 185, 129, 0.4)",
                    color: "#6ee7b7",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    textAlign: "center",
                  }}
                >
                  <div>Good</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.8 }}>{currentCard.interval <= 1 ? "6 days" : `${Math.round(currentCard.interval * currentCard.easeFactor)}d`}</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate("easy")}
                  disabled={submittingRating}
                  style={{
                    padding: "0.75rem 0.5rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(6, 182, 212, 0.15)",
                    border: "1px solid rgba(6, 182, 212, 0.4)",
                    color: "#67e8f9",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    textAlign: "center",
                  }}
                >
                  <div>Easy</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.8 }}>Bonus</div>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsFlipped(true)}
                className="btn btn-primary"
                style={{ width: "100%", padding: "0.85rem" }}
              >
                Reveal Answer (Space / Click)
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ── Flashcard Dashboard ─────────────────────────────────────────── */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {cards.length === 0 ? (
            <div className="glass-card" style={{ padding: "4rem 2rem", textAlign: "center" }}>
              <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>🧠</div>
              <h3 style={{ fontSize: "1.3rem", color: "#fff", marginBottom: "0.5rem" }}>
                No flashcards created yet
              </h3>
              <p style={{ color: "var(--text-secondary)", maxWidth: "460px", margin: "0 auto 1.5rem", fontSize: "0.9rem" }}>
                Auto-generate active-recall flashcards from your uploaded documents with built-in SM-2 spaced repetition scheduling.
              </p>
              <button
                onClick={() => setIsGenModalOpen(true)}
                disabled={documents.length === 0}
                className="btn btn-primary"
              >
                Auto-Generate Flashcards
              </button>
            </div>
          ) : (
            <div>
              <div
                className="glass-card"
                style={{
                  padding: "2rem",
                  marginBottom: "1.5rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "1.5rem",
                  background: dueCount > 0 ? "rgba(245, 158, 11, 0.08)" : "rgba(16, 185, 129, 0.08)",
                  border: dueCount > 0 ? "1px solid rgba(245, 158, 11, 0.3)" : "1px solid rgba(16, 185, 129, 0.3)",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "1.3rem", color: "#fff", marginBottom: "0.25rem" }}>
                    {dueCount > 0 ? `🔔 ${dueCount} Cards Due for Review` : "🎉 All Cards Reviewed for Today!"}
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
                    {dueCount > 0
                      ? "Review these cards now to maintain optimal memory retention based on the SM-2 algorithm."
                      : "Great job! You have cleared your review queue. You can review all cards or generate more."}
                  </p>
                </div>

                <div style={{ display: "flex", gap: "0.75rem" }}>
                  {dueCount > 0 && (
                    <button
                      onClick={() => {
                        setReviewMode(true);
                        setCurrentIndex(0);
                        setIsFlipped(false);
                      }}
                      className="btn btn-primary"
                    >
                      Start Due Review ({dueCount}) →
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setReviewMode(true);
                      setCurrentIndex(0);
                      setIsFlipped(false);
                    }}
                    className="btn btn-secondary"
                  >
                    Review All Cards ({cards.length})
                  </button>
                </div>
              </div>

              {/* Grid of All Cards */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "1.25rem",
                }}
              >
                {cards.map((c) => {
                  const isDue = new Date(c.nextReviewAt) <= new Date();
                  return (
                    <div
                      key={c.id}
                      className="glass-card"
                      style={{
                        padding: "1.5rem",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        borderLeft: isDue ? "4px solid var(--brand-amber)" : "4px solid var(--brand-green)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                          <span className="badge badge-purple" style={{ fontSize: "0.72rem" }}>
                            {c.topic || "Core Concept"}
                          </span>
                          <span style={{ fontSize: "0.75rem", color: isDue ? "var(--brand-amber)" : "var(--text-muted)" }}>
                            {isDue ? "Due Now" : `Interval: ${c.interval}d`}
                          </span>
                        </div>

                        <div style={{ fontSize: "0.98rem", fontWeight: 600, color: "#fff", marginBottom: "0.75rem" }}>
                          {c.front}
                        </div>

                        <div style={{ fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                          {c.back}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Generate Flashcards Modal ───────────────────────────────────── */}
      <AnimatePresence>
        {isGenModalOpen && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.75)",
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
                maxWidth: "460px",
                padding: "2rem",
                background: "var(--bg-secondary)",
                border: "1px solid var(--border-accent)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>Auto-Generate Flashcards</h3>
                <button
                  onClick={() => setIsGenModalOpen(false)}
                  style={{ background: "transparent", border: "none", color: "var(--text-secondary)", fontSize: "1.2rem", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>

              {genError && (
                <div className="alert alert-error" style={{ marginBottom: "1.25rem" }}>
                  ⚠️ {genError}
                </div>
              )}

              <form onSubmit={handleGenerate} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div className="form-group">
                  <label className="form-label">Number of Cards: {cardCount}</label>
                  <input
                    type="range"
                    min={4}
                    max={15}
                    value={cardCount}
                    onChange={(e) => setCardCount(parseInt(e.target.value))}
                    style={{ width: "100%", accentColor: "var(--brand-purple)" }}
                  />
                </div>

                <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                  Gemini extracts core principles and key definitions strictly from your uploaded course materials with source citations.
                </p>

                <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem" }}>
                  <button
                    type="button"
                    onClick={() => setIsGenModalOpen(false)}
                    className="btn btn-secondary"
                    style={{ flex: 1 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={generating}
                    style={{ flex: 1 }}
                  >
                    {generating ? (
                      <>
                        <span className="spinner" /> Generating...
                      </>
                    ) : (
                      "Generate Cards"
                    )}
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
