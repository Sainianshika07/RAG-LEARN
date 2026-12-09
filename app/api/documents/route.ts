import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { chunkDocument, normalizeHumanWrittenText } from "@/lib/rag/chunker";
import { batchEmbedTexts } from "@/lib/gemini";
import { getPineconeIndex } from "@/lib/pinecone";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const dynamic = "force-dynamic";

function getApiKey(): string | undefined {
  const candidates = [
    process.env.GOOGLE_GENAI_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  for (const k of candidates) {
    if (k && !k.includes("your-gemini-api-key") && !k.includes("dummy") && k.trim().length > 10) {
      return k.trim();
    }
  }
  return undefined;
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

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    const documents = await prisma.document.findMany({
      where: { courseId, userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        pageCount: true,
        chunkCount: true,
        status: true,
        errorMessage: true,
        summary: true,
        keyPoints: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ documents });
  } catch (error) {
    console.error("GET /api/documents error:", error);
    return NextResponse.json({ error: "Failed to fetch documents" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId || !session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ensure user record exists in database
    try {
      const email = session.user.email || `${userId}@raglearning.com`;
      const isObjectId = /^[0-9a-f]{24}$/i.test(userId);
      await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          ...(isObjectId ? { id: userId } : {}),
          email,
          name: session.user.name || "Student",
          passwordHash: "demo-or-session-hash",
        },
      });
    } catch (upsertErr) {
      console.warn("User upsert note:", upsertErr);
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const courseId = formData.get("courseId") as string | null;

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Verify course belongs to user
    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
    });

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Check size limit: 12MB
    if (file.size > 12 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 12MB limit. Please upload a smaller document." },
        { status: 413 }
      );
    }

    const fileName = file.name;
    const isPdf = fileName.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    const isTxt = fileName.toLowerCase().endsWith(".txt") || file.type === "text/plain";

    if (!isPdf && !isTxt) {
      return NextResponse.json(
        { error: "Only PDF (.pdf) and Plain Text (.txt) files are supported." },
        { status: 400 }
      );
    }

    // Create Initial Document record with "processing" status
    const docTitle = fileName.replace(/\.[^/.]+$/, "");
    const documentRecord = await prisma.document.create({
      data: {
        courseId,
        userId,
        title: docTitle,
        fileName,
        fileType: isPdf ? "pdf" : "txt",
        fileSize: file.size,
        status: "processing",
      },
    });

    // Parse Document Text
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText = "";
    let pageCount = 1;
    const pagesData: { pageNumber: number; text: string }[] = [];

    if (isTxt) {
      extractedText = new TextDecoder("utf-8").decode(buffer);
      pageCount = Math.max(1, Math.ceil(extractedText.length / 2500));
      for (let p = 1; p <= pageCount; p++) {
        const start = (p - 1) * 2500;
        pagesData.push({
          pageNumber: p,
          text: extractedText.slice(start, start + 2500),
        });
      }
    } else {
      // ── PDF Parsing Step 1: Standard pdf-parse ──────────────────────────────
      try {
        const pdfModule = await import("pdf-parse");
        const pdfParse = (pdfModule as any).default || pdfModule;
        const pdfResult = await pdfParse(buffer);

        if (pdfResult && pdfResult.text && pdfResult.text.trim().length > 40) {
          extractedText = pdfResult.text;
          pageCount = pdfResult.numpages || 1;

          // Split pages by form feed \f or distribute text
          const rawPages = extractedText.split(/\f/);
          if (rawPages.length > 1) {
            rawPages.forEach((pText, idx) => {
              pagesData.push({
                pageNumber: idx + 1,
                text: pText.trim(),
              });
            });
            pageCount = rawPages.length;
          } else {
            // Estimate pages evenly
            const charsPerPage = 2500;
            for (let p = 1; p <= pageCount; p++) {
              const start = (p - 1) * charsPerPage;
              pagesData.push({
                pageNumber: p,
                text: extractedText.slice(start, start + charsPerPage),
              });
            }
          }
        }
      } catch (pdfErr) {
        console.warn("Standard pdf-parse threw error; attempting Gemini OCR fallback:", pdfErr);
      }

      // ── PDF Parsing Step 2: Scanned / Compressed PDF OCR via Gemini 2.5 Flash ───
      if (!extractedText || extractedText.trim().length < 40) {
        console.log("PDF text is empty or scanned. Activating Gemini 2.5 Flash Multimodal OCR...");
        const apiKey = getApiKey();

        if (apiKey) {
          try {
            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

            const ocrPrompt =
              "Transcribe and extract all textual content, lecture notes, handwritten notes, definitions, formulas, and code from this PDF document. " +
              "Organize the extracted text with clear page markers formatted exactly like '--- Page 1 ---', '--- Page 2 ---', and retain all section headings.";

            const ocrResponse = await model.generateContent([
              {
                inlineData: {
                  mimeType: "application/pdf",
                  data: buffer.toString("base64"),
                },
              },
              ocrPrompt,
            ]);

            const geminiText = ocrResponse.response.text();
            if (geminiText && geminiText.trim().length > 40) {
              extractedText = geminiText;

              // Parse page markers from Gemini output
              const pageRegex = /---\s*Page\s*(\d+)\s*---/gi;
              const parts = extractedText.split(pageRegex);
              if (parts.length > 2) {
                let pNum = 1;
                for (let i = 1; i < parts.length; i += 2) {
                  const num = parseInt(parts[i]) || pNum;
                  const body = parts[i + 1] || "";
                  pagesData.push({ pageNumber: num, text: body.trim() });
                  pNum = num + 1;
                }
                pageCount = pagesData.length;
              } else {
                pageCount = Math.max(1, Math.ceil(extractedText.length / 2500));
              }
            }
          } catch (ocrErr) {
            console.error("Gemini Multimodal OCR error:", ocrErr);
          }
        }
      }
    }

    // If still empty after OCR
    if (!extractedText.trim() || extractedText.trim().length < 20) {
      await prisma.document.update({
        where: { id: documentRecord.id },
        data: {
          status: "failed",
          errorMessage:
            "Document appears to be completely blank or image-only without readable text.",
        },
      });
      return NextResponse.json(
        {
          error:
            "The uploaded file could not be parsed. Please ensure it contains readable text or high-contrast notes.",
        },
        { status: 422 }
      );
    }

    // Chunk Document
    const chunks = chunkDocument(extractedText, {
      chunkSize: 3200, // ~800 tokens
      chunkOverlap: 400, // ~100 tokens
      pages: pagesData.length > 0 ? pagesData : undefined,
    });

    if (chunks.length === 0) {
      await prisma.document.update({
        where: { id: documentRecord.id },
        data: {
          status: "failed",
          errorMessage: "Failed to create semantic chunks from document.",
        },
      });
      return NextResponse.json({ error: "Could not chunk document" }, { status: 422 });
    }

    // Save Chunks in DB
    const chunkCreates = chunks.map((c) => ({
      documentId: documentRecord.id,
      courseId,
      userId,
      chunkIndex: c.chunkIndex,
      pageNumber: c.pageNumber,
      sectionHeading: c.sectionHeading,
      text: c.text,
      tokenCount: c.tokenCount,
      pineconeId: `${documentRecord.id}_chunk_${c.chunkIndex}`,
    }));

    await prisma.chunk.createMany({
      data: chunkCreates,
    });

    // Embed and Upsert Vectors to Pinecone
    try {
      const textsToEmbed = chunks.map((c) => c.text);
      const embeddings = await batchEmbedTexts(textsToEmbed);

      const namespace = `${userId}_${courseId}`;
      const pineconeIndex = getPineconeIndex();

      const vectors = chunks.map((c, idx) => ({
        id: `${documentRecord.id}_chunk_${c.chunkIndex}`,
        values: embeddings[idx],
        metadata: {
          docId: documentRecord.id,
          courseId,
          docTitle,
          page: c.pageNumber,
          chunkIndex: c.chunkIndex,
          sectionHeading: c.sectionHeading,
          text: c.text,
        },
      }));

      // Upsert in batches of 50
      for (let i = 0; i < vectors.length; i += 50) {
        const slice = vectors.slice(i, i + 50);
        await pineconeIndex.namespace(namespace).upsert(slice);
      }
    } catch (pineErr) {
      console.warn("Pinecone vector store notice (using local chunk fallback):", pineErr);
    }

    // Update document to ready
    const updatedDoc = await prisma.document.update({
      where: { id: documentRecord.id },
      data: {
        status: "ready",
        pageCount,
        chunkCount: chunks.length,
        rawText: extractedText.slice(0, 100000),
      },
    });

    return NextResponse.json({
      success: true,
      document: updatedDoc,
      chunkCount: chunks.length,
      pageCount,
    });
  } catch (error) {
    console.error("POST /api/documents error:", error);
    const msg = error instanceof Error ? error.message : "Failed to process document";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("id");

    if (!documentId) {
      return NextResponse.json({ error: "Document ID required" }, { status: 400 });
    }

    const doc = await prisma.document.findFirst({
      where: { id: documentId, userId },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Delete chunks from Pinecone namespace
    try {
      const namespace = `${userId}_${doc.courseId}`;
      const pineconeIndex = getPineconeIndex();
      const chunks = await prisma.chunk.findMany({
        where: { documentId },
        select: { pineconeId: true },
      });
      const idsToDelete = chunks.map((c) => c.pineconeId).filter(Boolean) as string[];
      if (idsToDelete.length > 0) {
        await pineconeIndex.namespace(namespace).deleteMany(idsToDelete);
      }
    } catch (pineErr) {
      console.warn("Could not delete vectors from Pinecone:", pineErr);
    }

    // Cascade delete in Prisma
    await prisma.document.delete({
      where: { id: documentId },
    });

    return NextResponse.json({ success: true, message: "Document deleted" });
  } catch (error) {
    console.error("DELETE /api/documents error:", error);
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { documentId } = body;

    if (!documentId) {
      return NextResponse.json({ error: "documentId is required" }, { status: 400 });
    }

    const doc = await prisma.document.findFirst({
      where: { id: documentId, userId },
      include: { chunks: true },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (doc.chunks.length === 0) {
      await prisma.document.update({
        where: { id: documentId },
        data: {
          status: "failed",
          errorMessage: doc.errorMessage || "No readable text chunks exist in this document.",
        },
      });
      return NextResponse.json(
        { error: "This document has no readable text chunks to re-index. Please delete it and upload a readable PDF or TXT file." },
        { status: 400 }
      );
    }

    // Re-embed chunks and upsert to Pinecone
    const texts = doc.chunks.map((c) => c.text);
    const embeddings = await batchEmbedTexts(texts);
    const namespace = `${userId}_${doc.courseId}`;

    try {
      const pineconeIndex = getPineconeIndex();
      const vectors = doc.chunks.map((c, idx) => ({
        id: c.pineconeId || `${doc.id}_chunk_${c.chunkIndex}`,
        values: embeddings[idx],
        metadata: {
          docId: doc.id,
          courseId: doc.courseId,
          docTitle: doc.title,
          page: c.pageNumber,
          chunkIndex: c.chunkIndex,
          sectionHeading: c.sectionHeading || "Section",
          text: c.text,
        },
      }));

      for (let i = 0; i < vectors.length; i += 50) {
        await pineconeIndex.namespace(namespace).upsert(vectors.slice(i, i + 50));
      }
    } catch (pineErr) {
      console.warn("Pinecone re-indexing fallback:", pineErr);
    }

    await prisma.document.update({
      where: { id: documentId },
      data: { status: "ready" },
    });

    return NextResponse.json({ success: true, message: "Document re-indexed" });
  } catch (error) {
    console.error("PUT /api/documents error:", error);
    return NextResponse.json({ error: "Failed to re-index document" }, { status: 500 });
  }
}
