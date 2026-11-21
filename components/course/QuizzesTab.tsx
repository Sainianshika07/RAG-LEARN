"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface DocumentMeta {
  id: string;
  title: string;
}

interface Question {
  id: string;
  type: string;
  question: string;
  options: string | null;
  correctAnswer: string;
  explanation: string;
  sourceCitation: string | null;
}

interface QuizAttempt {
  id: string;
  score: number;
  completedAt: string;
}

interface QuizItem {
  id: string;
  title: string;
  difficulty: string;
  topic?: string | null;
  createdAt: string;
  _count: { questions: number; attempts: number };
  attempts?: QuizAttempt[];
  questions?: Question[];
}

interface QuizzesTabProps {
  courseId: string;
  courseTitle: string;
  documents: DocumentMeta[];
}

export function QuizzesTab({ courseId, courseTitle, documents }: QuizzesTabProps) {
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [quizResults, setQuizResults] = useState<any | null>(null);

  // Generator modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [questionCount, setQuestionCount] = useState(5);
  const [questionType, setQuestionType] = useState<"mixed" | "mcq" | "true_false" | "short_answer">("mixed");
  const [selectedDocId, setSelectedDocId] = useState("");
  const [genError, setGenError] = useState("");

  async function loadQuizzes() {
    try {
      setLoading(true);
      const res = await fetch(`/api/quiz?courseId=${courseId}`);
      if (res.ok) {
        const data = await res.json();
        setQuizzes(data.quizzes || []);
      }
    } catch (err) {
      console.error("Failed to load quizzes:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuizzes();
  }, [courseId]);

  async function handleStartQuiz(quizId: string) {
    try {
      setLoading(true);
      const res = await fetch(`/api/quiz?quizId=${quizId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveQuiz(data.quiz);
        setAnswers({});
        setQuizResults(null);
      }
    } catch (err) {
      console.error("Failed to load full quiz:", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateQuiz(e: React.FormEvent) {
    e.preventDefault();
    setGenError("");
    setGenerating(true);

    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          courseId,
          documentId: selectedDocId || undefined,
          difficulty,
          questionCount,
          type: questionType,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate quiz");
      }

      setIsModalOpen(false);
      await loadQuizzes();
      // Directly start newly generated quiz
      setActiveQuiz(data.quiz);
      setAnswers({});
      setQuizResults(null);
    } catch (err: any) {
      setGenError(err.message || "Failed to generate quiz");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmitQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (!activeQuiz) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          quizId: activeQuiz.id,
          answers,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit quiz");
      }

      setQuizResults(data);
      await loadQuizzes();
    } catch (err: any) {
      alert(err.message || "Could not submit quiz");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      {/* ── Active Quiz Interface ───────────────────────────────────────── */}
      {activeQuiz ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card"
          style={{ padding: "2.5rem" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem" }}>
            <div>
              <button
                onClick={() => {
                  setActiveQuiz(null);
                  setQuizResults(null);
                }}
                className="btn btn-sm btn-secondary"
                style={{ marginBottom: "0.75rem", fontSize: "0.8rem" }}
              >
                ← Back to Quiz List
              </button>
              <h2 style={{ fontSize: "1.6rem", color: "#fff", marginBottom: "0.25rem" }}>
                {activeQuiz.title}
              </h2>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <span className="badge badge-purple" style={{ textTransform: "capitalize" }}>
                  {activeQuiz.difficulty} Difficulty
                </span>
                <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                  {activeQuiz.questions?.length || 0} Questions
                </span>
              </div>
            </div>

            {quizResults && (
              <div
                style={{
                  textAlign: "right",
                  padding: "1rem 1.5rem",
                  borderRadius: "var(--radius-md)",
                  background:
                    quizResults.score >= 80
                      ? "rgba(16, 185, 129, 0.15)"
                      : quizResults.score >= 60
                      ? "rgba(245, 158, 11, 0.15)"
                      : "rgba(244, 63, 94, 0.15)",
                  border: "1px solid rgba(255, 255, 255, 0.1)",
                }}
              >
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Your Score</div>
                <div style={{ fontSize: "2rem", fontWeight: 900, color: "#fff" }}>
                  {quizResults.score}%
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  {quizResults.totalScore} / {quizResults.maxScore} Correct
                </div>
              </div>
            )}
          </div>

          {/* Form / Question List */}
          <form onSubmit={handleSubmitQuiz} style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
            {activeQuiz.questions?.map((q, idx) => {
              let parsedOptions: string[] = [];
              if (q.options) {
                try {
                  parsedOptions = JSON.parse(q.options);
                } catch {}
              }

              const resultItem = quizResults?.results?.find(
                (r: any) => r.questionId === q.id
              );

              return (
                <div
                  key={q.id}
                  style={{
                    padding: "1.5rem",
                    borderRadius: "var(--radius-md)",
                    background: resultItem
                      ? resultItem.isCorrect
                        ? "rgba(16, 185, 129, 0.08)"
                        : "rgba(244, 63, 94, 0.08)"
                      : "rgba(255, 255, 255, 0.02)",
                    border: resultItem
                      ? resultItem.isCorrect
                        ? "1px solid rgba(16, 185, 129, 0.3)"
                        : "1px solid rgba(244, 63, 94, 0.3)"
                      : "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                    <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--brand-cyan)" }}>
                      QUESTION {idx + 1}
                    </span>
                    {resultItem && (
                      <span
                        style={{
                          fontSize: "0.85rem",
                          fontWeight: 700,
                          color: resultItem.isCorrect ? "var(--brand-green)" : "#f43f5e",
                        }}
                      >
                        {resultItem.isCorrect ? "✓ Correct (+1)" : "✕ Incorrect"}
                      </span>
                    )}
                  </div>

                  <h4 style={{ fontSize: "1.1rem", color: "#fff", marginBottom: "1rem", lineHeight: 1.5 }}>
                    {q.question}
                  </h4>

                  {/* Options (MCQ or True/False) */}
                  {parsedOptions.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      {parsedOptions.map((opt, oIdx) => {
                        const isSelected = answers[q.id] === opt;
                        const isActualCorrect = resultItem && resultItem.correctAnswer === opt;
                        return (
                          <label
                            key={oIdx}
                            style={{
                              padding: "0.75rem 1rem",
                              borderRadius: "var(--radius-sm)",
                              background: isActualCorrect
                                ? "rgba(16, 185, 129, 0.2)"
                                : isSelected
                                ? "rgba(124, 58, 237, 0.25)"
                                : "rgba(255, 255, 255, 0.04)",
                              border: isActualCorrect
                                ? "1px solid var(--brand-green)"
                                : isSelected
                                ? "1px solid var(--brand-purple)"
                                : "1px solid transparent",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.75rem",
                              cursor: quizResults ? "default" : "pointer",
                              color: isActualCorrect ? "#6ee7b7" : "#fff",
                            }}
                          >
                            <input
                              type="radio"
                              name={`question-${q.id}`}
                              value={opt}
                              checked={isSelected}
                              disabled={!!quizResults}
                              onChange={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                            />
                            <span style={{ fontSize: "0.92rem" }}>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    // Short Answer
                    <div>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Type your answer here..."
                        value={answers[q.id] || ""}
                        disabled={!!quizResults}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                      />
                    </div>
                  )}

                  {/* Post-submission explanation & citation */}
                  {resultItem && (
                    <div
                      style={{
                        marginTop: "1rem",
                        padding: "1rem",
                        borderRadius: "var(--radius-sm)",
                        background: "rgba(0, 0, 0, 0.3)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                      }}
                    >
                      <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
                        <strong>Explanation:</strong> {resultItem.explanation}
                      </div>

                      {resultItem.citation && (
                        <div style={{ fontSize: "0.78rem", color: "var(--brand-cyan-light)" }}>
                          📖 <strong>Source Citation:</strong> {resultItem.citation.docTitle} (p. {resultItem.citation.page})
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {!quizResults ? (
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
                style={{ padding: "0.9rem 2rem", alignSelf: "flex-start" }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" /> Scoring Quiz...
                  </>
                ) : (
                  "Submit & View Grounded Score →"
                )}
              </button>
            ) : (
              <div style={{ display: "flex", gap: "1rem" }}>
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setQuizResults(null);
                  }}
                  className="btn btn-secondary"
                >
                  🔄 Retake Quiz
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuiz(null);
                    setQuizResults(null);
                  }}
                  className="btn btn-primary"
                >
                  Done / Back to Quizzes
                </button>
              </div>
            )}
          </form>
        </motion.div>
      ) : (
        /* ── Quiz List View ─────────────────────────────────────────────── */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <div
            className="glass-card"
            style={{
              padding: "1.5rem 2rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1rem",
            }}
          >
            <div>
              <h3 style={{ fontSize: "1.25rem", color: "#fff", marginBottom: "0.25rem" }}>
                Course Quizzes ({quizzes.length})
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
                AI-generated quizzes grounded in {courseTitle} materials. Instant scoring with source citations.
              </p>
            </div>

            <button
              onClick={() => setIsModalOpen(true)}
              disabled={documents.length === 0}
              className="btn btn-primary"
              style={{ fontSize: "0.88rem" }}
            >
              + Generate New Quiz
            </button>
          </div>

          {loading ? (
            <div style={{ textAlign: "center", padding: "3rem" }}>
              <div className="spinner" style={{ margin: "0 auto 1rem" }} />
              <p style={{ color: "var(--text-muted)" }}>Loading quizzes...</p>
            </div>
          ) : quizzes.length === 0 ? (
            <div className="glass-card" style={{ padding: "4rem 2rem", textAlign: "center" }}>
              <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>📝</div>
              <h4 style={{ fontSize: "1.2rem", color: "#fff", marginBottom: "0.5rem" }}>
                No quizzes generated yet
              </h4>
              <p style={{ color: "var(--text-secondary)", maxWidth: "460px", margin: "0 auto 1.5rem", fontSize: "0.9rem" }}>
                Generate an adaptive quiz based on your uploaded course documents to test your recall and find weak spots.
              </p>
              <button
                onClick={() => setIsModalOpen(true)}
                disabled={documents.length === 0}
                className="btn btn-primary"
              >
                Generate First Quiz
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                gap: "1.25rem",
              }}
            >
              {quizzes.map((quiz) => {
                const latestAttempt = quiz.attempts?.[0];
                return (
                  <motion.div
                    key={quiz.id}
                    whileHover={{ y: -3 }}
                    className="glass-card"
                    style={{
                      padding: "1.75rem",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                        <span className="badge badge-purple" style={{ textTransform: "capitalize", fontSize: "0.75rem" }}>
                          {quiz.difficulty}
                        </span>
                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {quiz._count.questions} Questions
                        </span>
                      </div>

                      <h4 style={{ fontSize: "1.15rem", color: "#fff", marginBottom: "0.5rem" }}>
                        {quiz.title}
                      </h4>

                      {quiz.topic && (
                        <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>
                          Topic: {quiz.topic}
                        </p>
                      )}

                      {latestAttempt && (
                        <div
                          style={{
                            padding: "0.5rem 0.75rem",
                            borderRadius: "6px",
                            background: "rgba(255, 255, 255, 0.03)",
                            border: "1px solid var(--border-subtle)",
                            fontSize: "0.8rem",
                            color: "var(--text-secondary)",
                            marginBottom: "1.25rem",
                          }}
                        >
                          Last Attempt Score:{" "}
                          <strong style={{ color: latestAttempt.score >= 70 ? "var(--brand-green)" : "#f43f5e" }}>
                            {latestAttempt.score}%
                          </strong>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleStartQuiz(quiz.id)}
                      className="btn btn-primary btn-sm"
                      style={{ width: "100%", marginTop: "0.75rem" }}
                    >
                      {latestAttempt ? "Retake Quiz →" : "Start Quiz →"}
                    </button>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Generate Quiz Modal ─────────────────────────────────────────── */}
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
                maxWidth: "500px",
                padding: "2rem",
                background: "var(--bg-secondary)",
                border: "1px solid var(--border-accent)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>Generate Adaptive Quiz</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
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

              <form onSubmit={handleGenerateQuiz} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                {/* Material Source */}
                <div className="form-group">
                  <label className="form-label">Source Document</label>
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="form-input"
                  >
                    <option value="">All Course Documents ({documents.length})</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Difficulty */}
                <div className="form-group">
                  <label className="form-label">Difficulty Level</label>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    {(["easy", "medium", "hard"] as const).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficulty(diff)}
                        style={{
                          flex: 1,
                          padding: "0.5rem",
                          borderRadius: "var(--radius-sm)",
                          border: difficulty === diff ? "1px solid var(--brand-purple)" : "1px solid var(--border-subtle)",
                          background: difficulty === diff ? "rgba(124, 58, 237, 0.25)" : "rgba(255, 255, 255, 0.05)",
                          color: difficulty === diff ? "#fff" : "var(--text-secondary)",
                          textTransform: "capitalize",
                          cursor: "pointer",
                          fontSize: "0.85rem",
                          fontWeight: 600,
                        }}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Question Type */}
                <div className="form-group">
                  <label className="form-label">Question Format</label>
                  <select
                    value={questionType}
                    onChange={(e) => setQuestionType(e.target.value as any)}
                    className="form-input"
                  >
                    <option value="mixed">Mixed (MCQ, True/False & Short Answer)</option>
                    <option value="mcq">Multiple Choice Only (MCQ)</option>
                    <option value="true_false">True / False Only</option>
                    <option value="short_answer">Short Answer Only</option>
                  </select>
                </div>

                {/* Number of Questions */}
                <div className="form-group">
                  <label className="form-label">Number of Questions: {questionCount}</label>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(parseInt(e.target.value))}
                    style={{ width: "100%", accentColor: "var(--brand-purple)" }}
                  />
                </div>

                <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem" }}>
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
                    disabled={generating}
                    style={{ flex: 1 }}
                  >
                    {generating ? (
                      <>
                        <span className="spinner" /> Generating...
                      </>
                    ) : (
                      "Generate Quiz"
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
