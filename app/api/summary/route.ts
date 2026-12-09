import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { extractJsonFromLLM, invokeGeminiSafe } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const SummaryRequestSchema = z.object({
  courseId: z.string().min(1, "courseId is required"),
  documentId: z.string().optional(),
  type: z.enum(["document", "key-points", "course"]).default("document"),
  forceRefresh: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validated = SummaryRequestSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { courseId, documentId, type, forceRefresh } = validated.data;

    // Check course access
    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
      include: {
        documents: {
          where: documentId ? { id: documentId } : undefined,
          select: { id: true, title: true, summary: true, keyPoints: true, pageCount: true },
        },
      },
    });

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    if (course.documents.length === 0) {
      return NextResponse.json(
        { error: "No documents available to summarize. Please upload materials first." },
        { status: 400 }
      );
    }

    const targetDoc = documentId ? course.documents[0] : null;

    // Check cached summary if not forcing refresh
    if (!forceRefresh && targetDoc && targetDoc.summary && type === "document") {
      let keyPoints: string[] = [];
      try {
        if (targetDoc.keyPoints) keyPoints = JSON.parse(targetDoc.keyPoints);
      } catch {}

      return NextResponse.json({
        summary: targetDoc.summary,
        keyPoints,
        cached: true,
        documentTitle: targetDoc.title,
      });
    }

    // Retrieve chunks for context
    const chunks = await prisma.chunk.findMany({
      where: {
        courseId,
        userId,
        ...(documentId ? { documentId } : {}),
      },
      include: { document: { select: { title: true } } },
      take: 20,
      orderBy: { chunkIndex: "asc" },
    });

    if (chunks.length === 0) {
      if (documentId) {
        const anyCourseChunks = await prisma.chunk.count({
          where: { courseId, userId },
        });
        if (anyCourseChunks > 0) {
          return NextResponse.json(
            { error: "No text chunks found in this selected document (it may be blank or scanned). Select another document from the dropdown." },
            { status: 400 }
          );
        }
      }
      return NextResponse.json(
        { error: "No text chunks found for summarization. Please upload a readable PDF or TXT file." },
        { status: 400 }
      );
    }

    const context = chunks
      .map(
        (c) =>
          `[Doc: ${c.document.title}, Page ${c.pageNumber}, Section: ${c.sectionHeading || "N/A"}]:\n${c.text}`
      )
      .join("\n\n---\n\n");

    const prompt = `You are an expert academic tutor summarizing learning materials for the course "${course.title}".

CRITICAL GROUNDING INSTRUCTIONS:
- Generate your summary ONLY using the retrieved course passages below.
- Do NOT bring in external or hallucinated topics.
- When summarizing key principles or theorems, cite the source document title and page number in brackets e.g. [Document, Page X].

Output format: Return STRICT, VALID JSON ONLY (no markdown fences, no extra text) with this exact schema:
{
  "summary": "A cohesive executive summary of 3-4 paragraphs covering the core subject matter.",
  "keyPoints": [
    "High-yield point 1 with citation [Doc, Page X]",
    "High-yield point 2 with citation [Doc, Page X]",
    "High-yield point 3 with citation [Doc, Page X]",
    "High-yield point 4 with citation [Doc, Page X]",
    "High-yield point 5 with citation [Doc, Page X]"
  ],
  "topics": [
    {
      "topic": "Topic or Chapter Name",
      "overview": "Brief breakdown of this topic based on text",
      "citation": "Document Title, Page X"
    }
  ]
}

Course Material Passages:
${context.slice(0, 16000)}`;

    const aiRes = await invokeGeminiSafe(prompt);
    const content = aiRes.text || "";

    let parsedResult = {
      summary: "",
      keyPoints: [] as string[],
      topics: [] as any[],
    };

    try {
      if (!content) throw new Error("Empty Gemini output");
      const rawJson = extractJsonFromLLM(content);
      parsedResult = {
        summary: typeof rawJson?.summary === "string" ? rawJson.summary : content,
        keyPoints: Array.isArray(rawJson?.keyPoints) ? rawJson.keyPoints.map(String) : [],
        topics: Array.isArray(rawJson?.topics) ? rawJson.topics : [],
      };
    } catch {
      const fallbackSummary = content && !content.trim().startsWith("{")
        ? content
        : chunks
            .slice(0, 4)
            .map((c) => `${c.text.slice(0, 350).trim()} [${c.document.title}, Page ${c.pageNumber}]`)
            .join("\n\n");
      parsedResult = {
        summary: fallbackSummary,
        keyPoints: chunks.slice(0, 5).map(
          (c) => `${(c.sectionHeading || "Key Takeaway")}: ${c.text.slice(0, 140).trim()}... [${c.document.title}, Page ${c.pageNumber}]`
        ),
        topics: chunks.slice(0, 4).map((c) => ({
          topic: c.sectionHeading || c.document.title,
          overview: c.text.slice(0, 220).trim(),
          citation: `${c.document.title}, Page ${c.pageNumber}`,
        })),
      };
    }

    // Cache if document-specific
    if (targetDoc) {
      await prisma.document.update({
        where: { id: targetDoc.id },
        data: {
          summary: parsedResult.summary,
          keyPoints: JSON.stringify(parsedResult.keyPoints),
        },
      });
    }

    // Record study session
    await prisma.studySession.create({
      data: {
        userId,
        courseId,
        durationMinutes: 3,
        activityType: "summary",
      },
    });

    return NextResponse.json({
      ...parsedResult,
      cached: false,
      documentTitle: targetDoc ? targetDoc.title : course.title,
    });
  } catch (error) {
    console.error("POST /api/summary error:", error);
    return NextResponse.json({ error: "Failed to generate summary" }, { status: 500 });
  }
}
