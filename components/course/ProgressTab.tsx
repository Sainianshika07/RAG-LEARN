"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface DocumentMeta {
  id: string;
  title: string;
}

interface WeakTopic {
  topic: string;
  accuracy: number;
  totalQuestions: number;
}

interface QuizScore {
  id: string;
  quizTitle: string;
  topic?: string | null;
  score: number;
  completedAt: string;
}

interface FlashcardStats {
  total: number;
  due: number;
  mastered: number;
  retentionRate: number;
}

interface StudyPlanDay {
  day: number;
  title: string;
  goal: string;
  activities: string[];
}

interface ProgressTabProps {
  courseId: string;
  courseTitle: string;
  documents: DocumentMeta[];
  onStartTargetedQuiz?: (topic: string) => void;
}

export function ProgressTab({ courseId, courseTitle, documents, onStartTargetedQuiz }: ProgressTabProps) {
  const [loading, setLoading] = useState(true);
  const [quizScores, setQuizScores] = useState<QuizScore[]>([]);
  const [avgScore, setAvgScore] = useState(0);
  const [weakTopics, setWeakTopics] = useState<WeakTopic[]>([]);
  const [flashcardStats, setFlashcardStats] = useState<FlashcardStats>({ total: 0, due: 0, mastered: 0, retentionRate: 0 });
  const [streakDays, setStreakDays] = useState(0);
  const [timeSpentMinutes, setTimeSpentMinutes] = useState(0);

  // Study Plan state
  const [studyPlan, setStudyPlan] = useState<any | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [examDate, setExamDate] = useState("");
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [togglingDay, setTogglingDay] = useState<number | null>(null);

  async function loadProgress() {
    try {
      setLoading(true);
      const res = await fetch(`/api/progress?courseId=${courseId}`);
      if (res.ok) {
        const data = await res.json();
        setQuizScores(data.quizScores || []);
        setAvgScore(data.avgQuizScore || 0);
        setWeakTopics(data.weakTopics || []);
        setFlashcardStats(data.flashcardStats || { total: 0, due: 0, mastered: 0, retentionRate: 0 });
        setStreakDays(data.streakDays || 0);
        setTimeSpentMinutes(data.timeSpentMinutes || 0);
      }

      // Fetch study plan
      const planRes = await fetch(`/api/study-plan?courseId=${courseId}`);
      if (planRes.ok) {
        const planData = await planRes.json();
        setStudyPlan(planData.studyPlan);
      }
    } catch (err) {
      console.error("Failed to load progress:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProgress();
  }, [courseId]);

  async function handleCreateStudyPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!examDate) return;

    setGeneratingPlan(true);
    try {
      const res = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          examDate,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create study plan");
      }

      setStudyPlan(data.studyPlan);
    } catch (err: any) {
      alert(err.message || "Failed to generate plan");
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleToggleDay(dayIndex: number) {
    if (!studyPlan) return;

    setTogglingDay(dayIndex);
    try {
      const res = await fetch("/api/study-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: studyPlan.id,
          dayIndex,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setStudyPlan((prev: any) => ({
          ...prev,
          completedDays: data.completedDays,
        }));
      }
    } catch (err) {
      console.error("Could not toggle day:", err);
    } finally {
      setTogglingDay(null);
    }
  }

  async function handleReviseWeakTopic(topic: string) {
    // Generate targeted quiz on weak topic
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          courseId,
          topic,
          difficulty: "medium",
          questionCount: 5,
          type: "mixed",
        }),
      });

      if (res.ok) {
        alert(`Targeted quiz created for topic "${topic}"! Head over to the Quizzes tab to take it.`);
      }
    } catch (err) {
      console.error("Could not generate revision quiz:", err);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
      {/* ── Key Metrics Overview ────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "1.25rem",
        }}
      >
        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.3rem" }}>
            Average Quiz Score
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: avgScore >= 70 ? "var(--brand-green)" : "#f43f5e" }}>
            {avgScore}%
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.3rem" }}>
            Study Streak
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--brand-amber)" }}>
            🔥 {streakDays} Day{streakDays === 1 ? "" : "s"}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.3rem" }}>
            Flashcards Mastered
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--brand-cyan)" }}>
            {flashcardStats.mastered} / {flashcardStats.total}
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.3rem" }}>
            Total Study Time
          </div>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#fff" }}>
            {timeSpentMinutes} mins
          </div>
        </div>
      </div>

      {/* ── Weak Topics Alert & Targeted Revision ───────────────────────── */}
      <div className="glass-card" style={{ padding: "2rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <span className="badge badge-amber" style={{ fontSize: "0.75rem", marginBottom: "0.3rem" }}>
              Targeted Improvement
            </span>
            <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>
              Weak Topics & Knowledge Gaps
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
              Topics where your quiz accuracy was below 75%. Generate targeted practice quizzes to turn them into strengths.
            </p>
          </div>
        </div>

        {weakTopics.length === 0 ? (
          <div
            style={{
              padding: "1.5rem",
              borderRadius: "var(--radius-md)",
              background: "rgba(16, 185, 129, 0.08)",
              border: "1px solid rgba(16, 185, 129, 0.25)",
              color: "#6ee7b7",
              fontSize: "0.92rem",
            }}
          >
            ✓ No major weak topics detected! Keep testing your recall with new quizzes.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {weakTopics.map((wt, idx) => (
              <div
                key={idx}
                style={{
                  padding: "1.25rem 1.5rem",
                  borderRadius: "var(--radius-md)",
                  background: "rgba(244, 63, 94, 0.08)",
                  border: "1px solid rgba(244, 63, 94, 0.25)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "1rem",
                }}
              >
                <div>
                  <h4 style={{ fontSize: "1.05rem", color: "#fff", marginBottom: "0.25rem" }}>
                    {wt.topic}
                  </h4>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Accuracy: <strong style={{ color: "#f43f5e" }}>{wt.accuracy}%</strong> ({wt.totalQuestions} questions tested)
                  </div>
                </div>

                <button
                  onClick={() => handleReviseWeakTopic(wt.topic)}
                  className="btn btn-sm btn-primary"
                  style={{ fontSize: "0.82rem" }}
                >
                  ⚡ Revise Weak Topic (Quiz)
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Exam Study Plan ─────────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: "2rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <span className="badge badge-purple" style={{ fontSize: "0.75rem", marginBottom: "0.3rem" }}>
              Personalized Roadmap
            </span>
            <h3 style={{ fontSize: "1.3rem", color: "#fff" }}>
              📅 Day-by-Day Exam Study Plan
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
              Input your exam date and the AI will analyze your course topics to build a realistic daily study plan.
            </p>
          </div>

          {!studyPlan && (
            <form onSubmit={handleCreateStudyPlan} style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
              <input
                type="date"
                className="form-input"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                required
                style={{ padding: "0.45rem 0.75rem", fontSize: "0.85rem", width: "auto" }}
              />
              <button
                type="submit"
                disabled={generatingPlan || !examDate}
                className="btn btn-primary btn-sm"
              >
                {generatingPlan ? "Generating..." : "Generate Plan →"}
              </button>
            </form>
          )}
        </div>

        {studyPlan && studyPlan.plan ? (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <span style={{ fontSize: "0.88rem", color: "var(--brand-cyan)" }}>
                Target Exam Date: {new Date(studyPlan.examDate).toLocaleDateString()}
              </span>
              <button
                onClick={() => setStudyPlan(null)}
                className="btn btn-sm btn-secondary"
                style={{ fontSize: "0.78rem" }}
              >
                Change Date / Reset Plan
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {studyPlan.plan.map((dayItem: StudyPlanDay, idx: number) => {
                const isCompleted = studyPlan.completedDays?.includes(idx);
                return (
                  <motion.div
                    key={idx}
                    style={{
                      padding: "1.25rem 1.5rem",
                      borderRadius: "var(--radius-md)",
                      background: isCompleted ? "rgba(16, 185, 129, 0.08)" : "rgba(255, 255, 255, 0.02)",
                      border: isCompleted ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid var(--border-subtle)",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "1.25rem",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isCompleted}
                      disabled={togglingDay === idx}
                      onChange={() => handleToggleDay(idx)}
                      style={{
                        width: "20px",
                        height: "20px",
                        marginTop: "0.2rem",
                        cursor: "pointer",
                        accentColor: "var(--brand-green)",
                      }}
                    />

                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: isCompleted ? "var(--brand-green)" : "var(--brand-cyan)" }}>
                          DAY {dayItem.day}: {dayItem.title}
                        </span>
                        {isCompleted && (
                          <span style={{ fontSize: "0.75rem", color: "var(--brand-green)", fontWeight: 600 }}>
                            ✓ Done
                          </span>
                        )}
                      </div>

                      <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "0.5rem" }}>
                        <strong>Goal:</strong> {dayItem.goal}
                      </p>

                      {dayItem.activities && (
                        <ul style={{ paddingLeft: "1.25rem", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                          {dayItem.activities.map((act, aIdx) => (
                            <li key={aIdx} style={{ marginBottom: "0.2rem" }}>
                              {act}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "2.5rem 1rem", color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Select an exam date above to create a day-by-day revision schedule.
          </div>
        )}
      </div>

      {/* ── Quiz Scores History ─────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: "2rem" }}>
        <h3 style={{ fontSize: "1.3rem", color: "#fff", marginBottom: "1rem" }}>
          📊 Recent Quiz Scores
        </h3>

        {quizScores.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            No quizzes completed yet. Complete a quiz to track your accuracy over time.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {quizScores.map((qs) => (
              <div
                key={qs.id}
                style={{
                  padding: "0.85rem 1.25rem",
                  borderRadius: "var(--radius-sm)",
                  background: "rgba(255, 255, 255, 0.02)",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <span style={{ fontSize: "0.95rem", color: "#fff", fontWeight: 600 }}>
                    {qs.quizTitle}
                  </span>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginLeft: "0.75rem" }}>
                    {new Date(qs.completedAt).toLocaleDateString()}
                  </span>
                </div>

                <span
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 800,
                    color: qs.score >= 80 ? "var(--brand-green)" : qs.score >= 60 ? "var(--brand-amber)" : "#f43f5e",
                  }}
                >
                  {qs.score}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
