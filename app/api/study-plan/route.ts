import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { extractJsonFromLLM, invokeGeminiSafe } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreatePlanSchema = z.object({
  courseId: z.string().min(1),
  examDate: z.string().min(1), // ISO string or YYYY-MM-DD
});

const ToggleDaySchema = z.object({
  planId: z.string().min(1),
  dayIndex: z.number().int().min(0),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string })?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validated = CreatePlanSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid parameters" },
        { status: 400 }
      );
    }

    const { courseId, examDate } = validated.data;
    const targetDate = new Date(examDate);
    const today = new Date();
    const diffTime = targetDate.getTime() - today.getTime();
    const diffDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

    const course = await prisma.course.findFirst({
      where: { id: courseId, userId },
      include: {
        documents: { select: { title: true, pageCount: true } },
      },
    });

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    // Get headings / topics from chunks
    const chunks = await prisma.chunk.findMany({
      where: { courseId, userId },
      select: { sectionHeading: true, pageNumber: true, document: { select: { title: true } } },
      take: 30,
    });

    const topics = Array.from(
      new Set(chunks.map((c) => c.sectionHeading).filter(Boolean))
    );

    const docList = course.documents.map((d) => `"${d.title}" (${d.pageCount} pages)`).join(", ");

    const prompt = `You are an expert academic planner creating a structured, day-by-day exam preparation schedule for "${course.title}".

Today's Date: ${today.toDateString()}
Exam Date: ${targetDate.toDateString()}
Available Days: ${diffDays}
Course Documents: ${docList || "Standard course material"}
Key Topics Found in Material: ${topics.join(", ") || "Foundations, Core Concepts, Practical Applications"}

GROUNDING RULE:
Create a realistic study plan distributed across the available ${Math.min(diffDays, 14)} study days.
Return STRICT, VALID JSON ONLY (no markdown blocks, no code fences):
{
  "plan": [
    {
      "day": 1,
      "title": "Topic or Milestone (e.g. Memory Management Fundamentals)",
      "goal": "Specific learning goal grounded in uploaded notes",
      "activities": [
        "Read Chapter 1 & 2",
        "Review 10 flashcards",
        "Take 5-question practice quiz"
      ]
    }
  ]
}`;

    const aiRes = await invokeGeminiSafe(prompt);
    const content = aiRes.text || "";

    let planDays: any[] = [];
    try {
      if (!content) throw new Error("Empty Gemini output");
      const rawJson = extractJsonFromLLM(content);
      const rawPlan = Array.isArray(rawJson) ? rawJson : Array.isArray(rawJson?.plan) ? rawJson.plan : [];
      planDays = rawPlan.filter((d: any) => d && typeof d.title === "string");
    } catch {
      planDays = [];
    }

    if (planDays.length === 0) {
      // Fallback day-by-day plan
      const numDays = Math.min(diffDays, 7);
      planDays = Array.from({ length: numDays }, (_, i) => ({
        day: i + 1,
        title: `Study Session ${i + 1}: ${topics[i % topics.length] || "Core Review"}`,
        goal: `Deeply understand ${topics[i % topics.length] || "the fundamental principles"} from the course documents.`,
        activities: [
          "Read highlighted passages in course documents",
          "Review due flashcards",
          "Take concept verification quiz",
        ],
      }));
    }

    const parsedPlan = { plan: planDays };

    // Save StudyPlan in Prisma
    const studyPlan = await prisma.studyPlan.create({
      data: {
        userId,
        courseId,
        examDate: targetDate,
        planData: JSON.stringify(parsedPlan.plan),
        completedDays: "[]",
      },
    });

    return NextResponse.json({
      success: true,
      studyPlan: {
        ...studyPlan,
        plan: parsedPlan.plan,
        completedDays: [],
      },
    });
  } catch (error) {
    console.error("POST /api/study-plan error:", error);
    return NextResponse.json({ error: "Failed to generate study plan" }, { status: 500 });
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

    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

    const plan = await prisma.studyPlan.findFirst({
      where: { courseId, userId },
      orderBy: { createdAt: "desc" },
    });

    if (!plan) {
      return NextResponse.json({ studyPlan: null });
    }

    let planData = [];
    let completedDays = [];
    try {
      planData = JSON.parse(plan.planData);
      completedDays = JSON.parse(plan.completedDays);
    } catch {}

    return NextResponse.json({
      studyPlan: {
        ...plan,
        plan: planData,
        completedDays,
      },
    });
  } catch (error) {
    console.error("GET /api/study-plan error:", error);
    return NextResponse.json({ error: "Failed to fetch study plan" }, { status: 500 });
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
    const validated = ToggleDaySchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const { planId, dayIndex } = validated.data;

    const plan = await prisma.studyPlan.findFirst({
      where: { id: planId, userId },
    });

    if (!plan) {
      return NextResponse.json({ error: "Study plan not found" }, { status: 404 });
    }

    let completed: number[] = [];
    try {
      completed = JSON.parse(plan.completedDays);
    } catch {}

    if (completed.includes(dayIndex)) {
      completed = completed.filter((d) => d !== dayIndex);
    } else {
      completed.push(dayIndex);
    }

    const updated = await prisma.studyPlan.update({
      where: { id: planId },
      data: { completedDays: JSON.stringify(completed) },
    });

    return NextResponse.json({
      success: true,
      completedDays: completed,
      studyPlan: updated,
    });
  } catch (error) {
    console.error("PUT /api/study-plan error:", error);
    return NextResponse.json({ error: "Failed to update day milestone" }, { status: 500 });
  }
}
