import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getGenerativeModel } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { calculateSM2, SM2Rating } from "@/lib/rag/sm2";
import { z } from "zod";

export const dynamic = "force-dynamic";

const GenerateFlashcardsSchema = z.object({
  action: z.literal("generate"),
  courseId: z.string().min(1),
  documentId: z.string().optional(),
  count: z.number().min(3).max(20).default(6),
  topic: z.string().optional(),
});

const ReviewFlashcardSchema = z.object({
  action: z.literal("review"),
  flashcardId: z.string().min(1),
  rating: z.enum(["again", "hard", "good", "easy"]),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // ── 1. Review Flashcard (SM-2 Spaced Repetition) ────────────────────────
    if (body.action === "review") {
      const validated = ReviewFlashcardSchema.safeParse(body);
      if (!validated.success) {
        return NextResponse.json(
          { error: validated.error.issues[0]?.message || "Invalid review data" },
          { status: 400 }
        );
      }

      const { flashcardId, rating } = validated.data;

      const card = await prisma.flashcard.findFirst({
        where: { id: flashcardId, userId },
      });

      if (!card) {
        return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
      }

      const sm2Result = calculateSM2(rating as SM2Rating, {
        easeFactor: card.easeFactor,
        interval: card.interval,
        repetitions: card.repetitions,
      });

      const updatedCard = await prisma.flashcard.update({
        where: { id: flashcardId },
        data: {
          easeFactor: sm2Result.easeFactor,
          interval: sm2Result.interval,
          repetitions: sm2Result.repetitions,
          nextReviewAt: sm2Result.nextReviewAt,
          lastReviewedAt: new Date(),
        },
      });

      // Record study activity
      await prisma.studySession.create({
        data: {
          userId,
          courseId: card.courseId,
          durationMinutes: 1,
          activityType: "flashcards",
        },
      });

      return NextResponse.json({
        success: true,
        flashcard: updatedCard,
        sm2: sm2Result,
      });
    }

    // ── 2. Auto-Generate Flashcards ─────────────────────────────────────────
    const validated = GenerateFlashcardsSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid parameters" },
        { status: 400 }
      );
    }

    const { courseId, documentId, count, topic } = validated.data;

    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
    });
    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Retrieve chunks
    const chunks = await prisma.chunk.findMany({
      where: {
        courseId,
        userId,
        ...(documentId ? { documentId } : {}),
      },
      include: { document: { select: { title: true } } },
      take: 16,
      orderBy: { chunkIndex: "asc" },
    });

    if (chunks.length === 0) {
      return NextResponse.json(
        { error: "No course documents uploaded yet. Upload documents first to generate flashcards." },
        { status: 400 }
      );
    }

    const context = chunks
      .map(
        (c) =>
          `[Document: "${c.document.title}", Page ${c.pageNumber}, Section: "${c.sectionHeading || "N/A"}"]\n${c.text}`
      )
      .join("\n\n---\n\n");

    const prompt = `You are an AI study coach generating high-yield spaced-repetition flashcards for "${course.title}".

CRITICAL GROUNDING RULES:
1. Every flashcard front and back MUST be based strictly on the uploaded text below.
2. Front: A concise question, key term, or conceptual prompt that tests understanding.
3. Back: A clear, memorable explanation or definition, citing document and page.
4. Citation: Source document title, page number, and key quote.

Number of flashcards: ${count}
${topic ? `Target Topic: ${topic}` : ""}

Return STRICT, VALID JSON ONLY (no markdown blocks, no code fences):
{
  "flashcards": [
    {
      "front": "What is ...?",
      "back": "Direct definition or mechanism according to the textbook...",
      "topic": "Concept / Topic Name",
      "citation": {
        "docTitle": "Textbook Title",
        "page": 5,
        "excerpt": "Quote from text..."
      }
    }
  ]
}

Source Material Passages:
${context.slice(0, 16000)}`;

    const model = getGenerativeModel();
    const result = await model.invoke(prompt);
    const content =
      typeof result.content === "string"
        ? result.content
        : JSON.stringify(result.content);

    let parsedResult = { flashcards: [] as any[] };
    try {
      const cleanJson = content.replace(/```json/g, "").replace(/```/g, "").trim();
      parsedResult = JSON.parse(cleanJson);
    } catch {
      parsedResult = {
        flashcards: chunks.slice(0, count).map((c) => ({
          front: `Explain the concept of ${c.sectionHeading || "this section"}`,
          back: c.text.slice(0, 180) + "...",
          topic: c.sectionHeading || "Core Concept",
          citation: {
            docTitle: c.document.title,
            page: c.pageNumber,
            excerpt: c.text.slice(0, 100),
          },
        })),
      };
    }

    const cardsToCreate = parsedResult.flashcards.map((f) => ({
      courseId,
      userId,
      documentId,
      front: f.front,
      back: f.back,
      topic: f.topic || topic || "General",
      sourceCitation: f.citation ? JSON.stringify(f.citation) : null,
      easeFactor: 2.5,
      interval: 0,
      repetitions: 0,
      nextReviewAt: new Date(), // due immediately for initial learning
    }));

    await prisma.flashcard.createMany({
      data: cardsToCreate,
    });

    const newCards = await prisma.flashcard.findMany({
      where: { courseId, userId },
      orderBy: { createdAt: "desc" },
      take: cardsToCreate.length,
    });

    return NextResponse.json({
      success: true,
      count: newCards.length,
      flashcards: newCards,
    });
  } catch (error) {
    console.error("POST /api/flashcards error:", error);
    return NextResponse.json({ error: "Failed to process flashcards" }, { status: 500 });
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
    const dueOnly = searchParams.get("dueOnly") === "true";

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    const now = new Date();

    const flashcards = await prisma.flashcard.findMany({
      where: {
        courseId,
        userId,
        ...(dueOnly ? { nextReviewAt: { lte: now } } : {}),
      },
      orderBy: { nextReviewAt: "asc" },
    });

    const totalCount = await prisma.flashcard.count({
      where: { courseId, userId },
    });

    const dueCount = await prisma.flashcard.count({
      where: { courseId, userId, nextReviewAt: { lte: now } },
    });

    return NextResponse.json({
      flashcards,
      totalCount,
      dueCount,
    });
  } catch (error) {
    console.error("GET /api/flashcards error:", error);
    return NextResponse.json({ error: "Failed to load flashcards" }, { status: 500 });
  }
}
