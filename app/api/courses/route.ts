import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreateCourseSchema = z.object({
  title: z.string().min(1, "Course title is required").max(100),
  description: z.string().max(500).optional().default(""),
  color: z.string().optional().default("#7c3aed"),
  icon: z.string().optional().default("📚"),
});

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const courses = await prisma.course.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: {
        documents: {
          select: {
            id: true,
            title: true,
            status: true,
            pageCount: true,
            chunkCount: true,
            createdAt: true,
          },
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
    });

    const now = new Date();
    const courseIds = courses.map((c) => c.id);
    const dueCountsRaw = courseIds.length > 0
      ? await prisma.flashcard.groupBy({
          by: ["courseId"],
          where: {
            courseId: { in: courseIds },
            userId,
            nextReviewAt: { lte: now },
          },
          _count: { _all: true },
        })
      : [];

    const dueMap = new Map(dueCountsRaw.map((row) => [row.courseId, row._count._all]));
    const coursesWithStats = courses.map((c) => ({
      ...c,
      dueFlashcards: dueMap.get(c.id) ?? 0,
    }));

    return NextResponse.json({ courses: coursesWithStats });
  } catch (error: unknown) {
    console.error("GET /api/courses error:", error);
    const msg = error instanceof Error ? error.message : String(error);
    let clientError = "Failed to fetch courses";
    if (/mongo|SCRAM|authentication|Server selection timeout|No such host|protocol|DATABASE_URL|P1001/i.test(msg)) {
      clientError =
        "Database connection failed. Check DATABASE_URL env var and MongoDB Atlas Network Access (0.0.0.0/0).";
    }
    return NextResponse.json(
      { error: clientError },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;

    if (!userId || !session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ensure user row exists in db (e.g. for demo user or freshly signed in)
    try {
      const email = session.user?.email || `${userId}@raglearning.com`;
      const isObjectId = /^[0-9a-f]{24}$/i.test(userId);
      await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          ...(isObjectId ? { id: userId } : {}),
          email,
          name: session.user?.name || "Student",
          passwordHash: "oauth-or-demo-hash",
        },
      });
    } catch {
      // User may already exist
    }

    const body = await request.json();
    const validated = CreateCourseSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { title, description, color, icon } = validated.data;

    const course = await prisma.course.create({
      data: {
        userId,
        title: title.trim(),
        description: description?.trim(),
        color,
        icon,
      },
    });

    return NextResponse.json({ course }, { status: 201 });
  } catch (error) {
    console.error("POST /api/courses error:", error);
    return NextResponse.json(
      { error: "Failed to create course" },
      { status: 500 }
    );
  }
}
