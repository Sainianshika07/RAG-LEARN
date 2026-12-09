import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { embedText, invokeGeminiSafe } from "@/lib/gemini";
import { getPineconeIndex } from "@/lib/pinecone";
import { prisma } from "@/lib/prisma";
import { evaluateRAGTriad } from "@/lib/rag/evaluator";
import { z } from "zod";

export const dynamic = "force-dynamic";

const ChatRequestSchema = z.object({
  courseId: z.string().min(1, "courseId is required"),
  message: z.string().min(1, "Message cannot be empty"),
  mode: z.enum(["explain-simply", "in-depth", "exam-style"]).default("explain-simply"),
  documentId: z.string().optional(),
  sessionId: z.string().optional(),
  topK: z.number().min(1).max(10).default(4),
});

/**
 * Extracts core conceptual search terms from conversational or colloquial human queries.
 * Handles student phrasing like "hey can u tell me what happens when...", "what's the deal with...", etc.
 */
function extractSemanticSearchQuery(rawQuery: string): string {
  const conversationalStopWords = [
    /\b(can you please|could you please|can u|can you|tell me about|explain to me|i want to know|what is the deal with|idk what|help me understand|what happens when|why does|how does|what is|what are|in simple words|in plain english|in hindi|in spanish|in french)\b/gi,
  ];

  let cleaned = rawQuery;
  for (const pattern of conversationalStopWords) {
    cleaned = cleaned.replace(pattern, " ");
  }

  cleaned = cleaned.replace(/[?!,.]/g, " ").replace(/\s+/g, " ").trim();

  // If cleaning leaves sufficient keywords, use it alongside raw query to improve retrieval
  return cleaned.length > 5 ? `${rawQuery} ${cleaned}` : rawQuery;
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId || !session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validated = ChatRequestSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { courseId, message, mode, documentId, sessionId, topK } = validated.data;
    const startTime = Date.now();

    // Verify course access
    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
    });
    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Embed Query with human language semantic enhancement
    const searchQuery = extractSemanticSearchQuery(message);
    const queryVector = await embedText(searchQuery);
    const namespace = `${userId}_${courseId}`;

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

    let citations: CitationItem[] = [];

    // Query Pinecone (with automatic fallback to MongoDB chunks on error or 0 matches)
    try {
      const pineconeIndex = getPineconeIndex();
      const filter = documentId ? { docId: { $eq: documentId } } : undefined;

      const queryResponse = await pineconeIndex.namespace(namespace).query({
        vector: queryVector,
        topK,
        includeMetadata: true,
        filter,
      });

      const matches = queryResponse.matches || [];
      citations = matches.map((m, idx) => ({
        id: m.id,
        docId: (m.metadata?.docId as string) || "",
        docTitle: (m.metadata?.docTitle as string) || "Document",
        page: (m.metadata?.page as number) || 1,
        chunkIndex: (m.metadata?.chunkIndex as number) ?? idx,
        sectionHeading: (m.metadata?.sectionHeading as string) || "General",
        text: (m.metadata?.text as string) || "",
        score: Number((m.score || 0).toFixed(3)),
      }));
    } catch (pineErr) {
      console.warn("Pinecone retrieval error, falling back to MongoDB chunks:", pineErr);
    }

    if (citations.length === 0) {
      const dbChunks = await prisma.chunk.findMany({
        where: {
          courseId,
          userId,
          ...(documentId ? { documentId } : {}),
        },
        include: { document: { select: { title: true } } },
        take: 30,
        orderBy: { chunkIndex: "asc" },
      });

      const queryTerms = searchQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 2);

      const ranked = dbChunks
        .map((c) => {
          const lower = c.text.toLowerCase();
          const hits = queryTerms.reduce((acc, term) => (lower.includes(term) ? acc + 1 : acc), 0);
          return { chunk: c, hits };
        })
        .sort((a, b) => b.hits - a.hits)
        .slice(0, topK);

      citations = ranked.map(({ chunk: c, hits }, idx) => ({
        id: c.pineconeId || `${c.documentId}_chunk_${c.chunkIndex}`,
        docId: c.documentId,
        docTitle: c.document.title,
        page: c.pageNumber,
        chunkIndex: c.chunkIndex,
        sectionHeading: c.sectionHeading || "Topic",
        text: c.text,
        score: Number((hits > 0 ? Math.min(0.95, 0.72 + hits * 0.05) : 0.65 - idx * 0.05).toFixed(3)),
      }));
    }

    // Grounding System Prompts by Mode
    let modeInstruction = "";
    if (mode === "explain-simply") {
      modeInstruction =
        "Explain the concepts clearly, warmly, and intuitively using everyday analogies and plain human language, suitable for high school or early undergraduate students.";
    } else if (mode === "in-depth") {
      modeInstruction =
        "Provide a comprehensive, academic, and rigorous explanation with full technical depth, formal definitions, and step-by-step logic.";
    } else if (mode === "exam-style") {
      modeInstruction =
        "Format the answer as an exam-ready model response. Use bold headings, bullet points, concise high-scoring points, and standard test rubrics.";
    }

    const contextText = citations
      .map(
        (c, idx) =>
          `[Source ${idx + 1}]: "${c.docTitle}", Page ${c.page}, Section "${c.sectionHeading}"\n${c.text}`
      )
      .join("\n\n---\n\n");

    const prompt = `You are a brilliant, empathetic AI Tutor on the RAG Learning Platform for the course "${course.title}".

HUMAN LANGUAGE UNDERSTANDING & MULTILINGUAL CAPABILITIES:
1. Deeply understand natural, informal human language, colloquial phrasing, student slang, typos, and everyday conversational questions.
2. Multilingual Support: Detect the language the student is writing in (e.g. English, Spanish, Hindi, French, German, Mandarin, Portuguese, etc.) or whatever language they ask you to explain in. Respond fluently and naturally in that same language, accurately translating the facts from the source material.
3. Tone: Be encouraging, articulate, and patient like an exceptional human professor.

CRITICAL GROUNDING RULES:
1. Answer the student's question ONLY using the facts from the retrieved sources below.
2. If the answer cannot be determined or is NOT contained within the provided context, state politely in the student's language:
   "Based on your uploaded course materials for ${course.title}, this topic is not covered in the documents provided."
   Do NOT hallucinate, guess, or extrapolate external facts.
3. Every factual point or concept in your explanation must cite the relevant source document and page number in parentheses, e.g. (Source: "Document Name", Page X).
4. Tone & Style Mode: ${modeInstruction}

Retrieved Course Sources:
${contextText || "No relevant document passages found."}

Student Question:
${message}

Grounded AI Tutor Answer:`;

    const aiRes = await invokeGeminiSafe(prompt);
    let answer = aiRes.text?.trim() || "";

    if (!answer) {
      if (citations.length === 0) {
        answer = `Based on your uploaded course materials for **${course.title}**, no readable passages were found yet. Please upload a readable PDF or text document in the **Documents** tab.`;
      } else {
        const excerptBullets = citations
          .slice(0, 3)
          .map(
            (c) =>
              `- **${c.sectionHeading || "Section"}** *(Source: "${c.docTitle}", Page ${c.page})*: ${c.text.slice(0, 320).trim()}${c.text.length > 320 ? "..." : ""}`
          )
          .join("\n");
        answer = `Here are the most relevant grounded passages from your **${course.title}** materials:\n\n${excerptBullets}`;
      }
    }

    const latencyMs = Date.now() - startTime;

    // RAG Triad Evaluation
    const evalMetrics = evaluateRAGTriad(message, contextText, answer);

    // Save or update ChatSession and ChatMessage
    let activeSessionId = sessionId;
    try {
      if (!activeSessionId) {
        const newSession = await prisma.chatSession.create({
          data: {
            userId,
            courseId,
            documentId,
            namespaceId: namespace,
            title: message.slice(0, 45) + (message.length > 45 ? "..." : ""),
            mode,
          },
        });
        activeSessionId = newSession.id;
      }

      // Record User Message
      await prisma.chatMessage.create({
        data: {
          sessionId: activeSessionId,
          role: "user",
          content: message,
          mode,
        },
      });

      // Record Assistant Message with Citations
      await prisma.chatMessage.create({
        data: {
          sessionId: activeSessionId,
          role: "assistant",
          content: answer,
          citations: JSON.stringify(citations),
          mode,
        },
      });

      // Record Eval Metrics
      await prisma.rAGEvalMetrics.create({
        data: {
          sessionId: activeSessionId,
          query: message,
          faithfulness: evalMetrics.faithfulness,
          answerRelevance: evalMetrics.answerRelevance,
          contextRecall: evalMetrics.contextRecall,
          latencyMs,
          topK,
        },
      });

      // Record Study Session activity (2 minutes per turn)
      await prisma.studySession.create({
        data: {
          userId,
          courseId,
          durationMinutes: 2,
          activityType: "chat",
        },
      });
    } catch (saveErr) {
      console.warn("Could not persist chat message:", saveErr);
    }

    return NextResponse.json({
      success: true,
      sessionId: activeSessionId,
      answer,
      citations,
      evalMetrics: {
        ...evalMetrics,
        latencyMs,
      },
    });
  } catch (error) {
    console.error("POST /api/chat error:", error);
    return NextResponse.json(
      { error: "Failed to generate tutor response" },
      { status: 500 }
    );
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
    const sessionId = searchParams.get("sessionId");

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    if (sessionId) {
      const chatSession = await prisma.chatSession.findFirst({
        where: { id: sessionId, userId, courseId },
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
      return NextResponse.json({ chatSession });
    }

    const sessions = await prisma.chatSession.findMany({
      where: { courseId, userId },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        _count: { select: { messages: true } },
      },
    });

    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("GET /api/chat error:", error);
    return NextResponse.json({ error: "Failed to load chat history" }, { status: 500 });
  }
}
