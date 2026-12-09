import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId");

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    const now = new Date();

    // Run independent MongoDB queries in parallel to minimize latency
    const [attempts, totalFlashcards, dueFlashcards, masteredFlashcards, studySessions] =
      await Promise.all([
        prisma.quizAttempt.findMany({
          where: {
            userId,
            quiz: { courseId },
          },
          orderBy: { completedAt: "asc" },
          include: {
            quiz: { select: { title: true, topic: true, difficulty: true } },
          },
        }),
        prisma.flashcard.count({
          where: { courseId, userId },
        }),
        prisma.flashcard.count({
          where: { courseId, userId, nextReviewAt: { lte: now } },
        }),
        prisma.flashcard.count({
          where: { courseId, userId, repetitions: { gte: 3 } },
        }),
        prisma.studySession.findMany({
          where: { courseId, userId },
          orderBy: { createdAt: "desc" },
          select: { durationMinutes: true, createdAt: true },
        }),
      ]);

    // 2. Identify Weak Topics from Quiz Attempts
    const topicStats: Record<string, { correct: number; total: number }> = {};
    for (const att of attempts) {
      try {
        const answers = JSON.parse(att.answers);
        if (Array.isArray(answers)) {
          for (const ans of answers) {
            const topic = att.quiz.topic || "General";
            if (!topicStats[topic]) topicStats[topic] = { correct: 0, total: 0 };
            topicStats[topic].total += 1;
            if (ans.isCorrect) topicStats[topic].correct += 1;
          }
        }
      } catch {}
    }

    const weakTopics = Object.entries(topicStats)
      .map(([topic, stat]) => ({
        topic,
        accuracy: Math.round((stat.correct / stat.total) * 100),
        totalQuestions: stat.total,
      }))
      .filter((t) => t.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);

    const totalMinutes = studySessions.reduce(
      (acc, s) => acc + (s.durationMinutes || 0),
      0
    );

    // Calculate Streak (distinct days with study activity)
    const uniqueDays = new Set(
      studySessions.map((s) => s.createdAt.toISOString().slice(0, 10))
    );
    const streakDays = uniqueDays.size;

    // Average Quiz Score
    const avgQuizScore =
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + a.score, 0) / attempts.length
          )
        : 0;

    return NextResponse.json({
      quizScores: attempts.map((a) => ({
        id: a.id,
        quizTitle: a.quiz.title,
        topic: a.quiz.topic,
        score: a.score,
        completedAt: a.completedAt,
      })),
      avgQuizScore,
      weakTopics,
      flashcardStats: {
        total: totalFlashcards,
        due: dueFlashcards,
        mastered: masteredFlashcards,
        retentionRate:
          totalFlashcards > 0
            ? Math.round((masteredFlashcards / totalFlashcards) * 100)
            : 0,
      },
      timeSpentMinutes: totalMinutes,
      streakDays,
      totalAttempts: attempts.length,
    });
  } catch (error) {
    console.error("GET /api/progress error:", error);
    return NextResponse.json(
      { error: "Failed to fetch progress metrics" },
      { status: 500 }
    );
  }
}
