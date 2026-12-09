import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { extractJsonFromLLM, invokeGeminiSafe } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const GenerateQuizSchema = z.object({
  action: z.literal("generate"),
  courseId: z.string().min(1),
  documentId: z.string().optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  questionCount: z.number().min(2).max(15).default(5),
  type: z.enum(["mcq", "true_false", "short_answer", "mixed"]).default("mixed"),
  topic: z.string().optional(),
});

const SubmitQuizSchema = z.object({
  action: z.literal("submit"),
  quizId: z.string().min(1),
  answers: z.record(z.string()), // questionId -> studentAnswer
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // ── 1. Submit Quiz Attempt ──────────────────────────────────────────────
    if (body.action === "submit") {
      const validated = SubmitQuizSchema.safeParse(body);
      if (!validated.success) {
        return NextResponse.json(
          { error: validated.error.issues[0]?.message || "Invalid submission" },
          { status: 400 }
        );
      }

      const { quizId, answers } = validated.data;

      const quiz = await prisma.quiz.findFirst({
        where: { id: quizId, userId },
        include: { questions: true },
      });

      if (!quiz) {
        return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
      }

      let totalScore = 0;
      const questionResults = quiz.questions.map((q) => {
        const studentAns = (answers[q.id] || "").trim().toLowerCase();
        const correctAns = q.correctAnswer.trim().toLowerCase();

        let isCorrect = false;
        if (q.type === "mcq" || q.type === "true_false") {
          isCorrect = studentAns === correctAns;
        } else {
          // Short answer fuzzy comparison or keyword match
          isCorrect =
            studentAns === correctAns ||
            correctAns.includes(studentAns) ||
            studentAns.includes(correctAns);
        }

        if (isCorrect) totalScore += 1;

        let citationObj = null;
        try {
          if (q.sourceCitation) citationObj = JSON.parse(q.sourceCitation);
        } catch {}

        return {
          questionId: q.id,
          question: q.question,
          type: q.type,
          studentAnswer: answers[q.id] || "No answer",
          correctAnswer: q.correctAnswer,
          isCorrect,
          explanation: q.explanation,
          citation: citationObj,
        };
      });

      const maxScore = quiz.questions.length;
      const percentage = Math.round((totalScore / maxScore) * 100);

      // Save attempt
      const attempt = await prisma.quizAttempt.create({
        data: {
          quizId,
          userId,
          score: percentage,
          maxScore: 100,
          answers: JSON.stringify(questionResults),
        },
      });

      // Record study session
      await prisma.studySession.create({
        data: {
          userId,
          courseId: quiz.courseId,
          durationMinutes: 5,
          activityType: "quiz",
        },
      });

      return NextResponse.json({
        success: true,
        attemptId: attempt.id,
        score: percentage,
        totalScore,
        maxScore,
        results: questionResults,
      });
    }

    // ── 2. Generate New Quiz ────────────────────────────────────────────────
    const validated = GenerateQuizSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid quiz parameters" },
        { status: 400 }
      );
    }

    const { courseId, documentId, difficulty, questionCount, type, topic } = validated.data;

    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
    });
    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Fetch chunks
    const chunks = await prisma.chunk.findMany({
      where: {
        courseId,
        userId,
        ...(documentId ? { documentId } : {}),
      },
      include: { document: { select: { title: true } } },
      take: 18,
      orderBy: { chunkIndex: "asc" },
    });

    if (chunks.length === 0) {
      return NextResponse.json(
        { error: "No course documents uploaded yet. Upload documents first to generate quizzes." },
        { status: 400 }
      );
    }

    const context = chunks
      .map(
        (c) =>
          `[Document: "${c.document.title}", Page: ${c.pageNumber}, Section: "${c.sectionHeading || "N/A"}"]\n${c.text}`
      )
      .join("\n\n---\n\n");

    const prompt = `You are an expert academic examiner creating a rigorous, grounded quiz for "${course.title}".

CRITICAL GROUNDING RULES:
1. Every question, option, answer, and explanation MUST be derived 100% strictly from the provided passages below.
2. Do NOT test anything outside these passages.
3. For every question, provide:
   - "type": "mcq" | "true_false" | "short_answer"
   - "question": Clear question prompt
   - "options": Array of 4 strings for mcq, array of ["True", "False"] for true_false, null for short_answer
   - "correctAnswer": Exact match string (e.g. "True", or the exact option text)
   - "explanation": Why this answer is correct based on the material
   - "sourceCitation": { "docTitle": "...", "page": number, "excerpt": "brief quote from text" }

Difficulty: ${difficulty.toUpperCase()}
Number of questions: ${questionCount}
Question types requested: ${type === "mixed" ? "Mix of MCQ, True/False, and Short Answer" : type}
${topic ? `Target Topic: ${topic}` : ""}

Return STRICT, VALID JSON ONLY (no markdown blocks, no code fences):
{
  "title": "Quiz Title (e.g. Chapter 3: Memory Hierarchy Mastery)",
  "questions": [
    {
      "type": "mcq",
      "question": "What is ...?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "explanation": "According to page X, ...",
      "sourceCitation": {
        "docTitle": "Operating Systems",
        "page": 4,
        "excerpt": "Page quote..."
      }
    }
  ]
}

Course Passages:
${context.slice(0, 16000)}`;

    const aiRes = await invokeGeminiSafe(prompt);
    const content = aiRes.text || "";

    let parsedQuiz = {
      title: `${course.title} Mastery Quiz`,
      questions: [] as any[],
    };

    try {
      if (!content) throw new Error("Empty Gemini output");
      const rawJson = extractJsonFromLLM(content);
      const rawQuestions = Array.isArray(rawJson)
        ? rawJson
        : Array.isArray(rawJson?.questions)
          ? rawJson.questions
          : [];
      const validQuestions = rawQuestions.filter(
        (q: any) => q && typeof q.question === "string" && q.question.trim().length > 0
      );
      if (validQuestions.length === 0) {
        throw new Error("No valid questions in Gemini JSON");
      }
      parsedQuiz = {
        title: typeof rawJson?.title === "string" ? rawJson.title : `${course.title} Mastery Quiz`,
        questions: validQuestions,
      };
    } catch {
      // Fallback questions if Gemini is unavailable or JSON parsing fails
      parsedQuiz = {
        title: `${course.title} Concept Check`,
        questions: chunks.slice(0, questionCount).map((c) => {
          const snippet = c.text.replace(/\s+/g, " ").trim().slice(0, 90);
          return {
            type: "mcq",
            question: `According to ${c.document.title} (Page ${c.pageNumber}), which statement matches "${c.sectionHeading || "this section"}"?`,
            options: [
              snippet + "...",
              "None of the concepts in this chapter apply",
              "Only unverified external assumptions apply",
              "Contradicts the stated material",
            ],
            correctAnswer: snippet + "...",
            explanation: `Directly stated in ${c.document.title}, page ${c.pageNumber}.`,
            sourceCitation: {
              docTitle: c.document.title,
              page: c.pageNumber,
              excerpt: c.text.slice(0, 140),
            },
          };
        }),
      };
    }

    // Create Quiz in Prisma
    const createdQuiz = await prisma.quiz.create({
      data: {
        courseId,
        userId,
        documentId,
        title: parsedQuiz.title || `${course.title} Quiz`,
        difficulty,
        topic: topic || "Course Material",
        questions: {
          create: parsedQuiz.questions.map((q, idx) => ({
            type: q.type || "mcq",
            question: q.question,
            options: q.options ? JSON.stringify(q.options) : null,
            correctAnswer: q.correctAnswer || "",
            explanation: q.explanation || "Grounded in source text",
            sourceCitation: q.sourceCitation ? JSON.stringify(q.sourceCitation) : null,
            order: idx,
          })),
        },
      },
      include: {
        questions: true,
      },
    });

    return NextResponse.json({
      success: true,
      quiz: createdQuiz,
    });
  } catch (error) {
    console.error("POST /api/quiz error:", error);
    return NextResponse.json({ error: "Failed to generate or submit quiz" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId");
    const quizId = searchParams.get("quizId");

    if (quizId) {
      const quiz = await prisma.quiz.findFirst({
        where: { id: quizId, userId },
        include: {
          questions: { orderBy: { order: "asc" } },
          attempts: { orderBy: { completedAt: "desc" } },
        },
      });
      if (!quiz) {
        return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
      }
      return NextResponse.json({ quiz });
    }

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    const quizzes = await prisma.quiz.findMany({
      where: { courseId, userId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { questions: true, attempts: true } },
        attempts: {
          orderBy: { completedAt: "desc" },
          take: 1,
          select: { score: true, completedAt: true },
        },
      },
    });

    return NextResponse.json({ quizzes });
  } catch (error) {
    console.error("GET /api/quiz error:", error);
    return NextResponse.json({ error: "Failed to fetch quizzes" }, { status: 500 });
  }
}
