import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPineconeIndex } from "@/lib/pinecone";
import { z } from "zod";

export const dynamic = "force-dynamic";

const UpdateCourseSchema = z.object({
  title: z.string().min(1, "Course title is required").max(100).optional(),
  description: z.string().max(500).optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const now = new Date();

    const [course, dueFlashcards] = await Promise.all([
      prisma.course.findFirst({
        where: { id, userId },
        include: {
          documents: {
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
              createdAt: true,
              updatedAt: true,
            },
          },
          quizzes: {
            orderBy: { createdAt: "desc" },
            include: {
              _count: { select: { questions: true, attempts: true } },
              attempts: {
                orderBy: { completedAt: "desc" },
                take: 1,
                select: { score: true, maxScore: true, completedAt: true },
              },
            },
          },
          studyPlans: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          _count: {
            select: {
              documents: true,
              quizzes: true,
              flashcards: true,
              chatSessions: true,
            },
          },
        },
      }),
      prisma.flashcard.count({
        where: {
          courseId: id,
          userId,
          nextReviewAt: { lte: now },
        },
      }),
    ]);

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    return NextResponse.json({
      course: {
        ...course,
        dueFlashcards,
      },
    });
  } catch (error) {
    console.error("GET /api/courses/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch course details" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const validated = UpdateCourseSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const existing = await prisma.course.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    const updated = await prisma.course.update({
      where: { id },
      data: validated.data,
    });

    return NextResponse.json({ course: updated });
  } catch (error) {
    console.error("PUT /api/courses/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update course" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const existing = await prisma.course.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Try deleting vectors from Pinecone namespace
    try {
      const namespace = `${userId}_${id}`;
      const index = getPineconeIndex();
      await index.namespace(namespace).deleteAll();
    } catch (pineErr) {
      console.warn("Could not delete Pinecone namespace vectors:", pineErr);
    }

    // Cascade delete in Prisma
    await prisma.course.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Course deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/courses/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete course" },
      { status: 500 }
    );
  }
}
