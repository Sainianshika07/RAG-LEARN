import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getGeminiApiKey, invokeGeminiSafe } from "@/lib/gemini";

export const dynamic = "force-dynamic";

function sanitizeDbError(raw: string): string {
  // Never leak connection strings or passwords in diagnostics
  return raw
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/gi, "mongodb+srv://<redacted>")
    .slice(0, 220);
}

export async function GET(request: NextRequest) {
  const dbUrl = process.env.DATABASE_URL || "";
  const isMongoProtocol = dbUrl.startsWith("mongodb://") || dbUrl.startsWith("mongodb+srv://");
  const hasPlaceholder =
    dbUrl.includes("<db_password>") ||
    dbUrl.includes("<username>") ||
    dbUrl.includes("<password>") ||
    dbUrl.includes("cluster0.mongodb.net");

  const envCheck = {
    hasDatabaseUrl: Boolean(dbUrl),
    isMongoProtocol,
    hasPlaceholder,
    nextAuthUrl: process.env.NEXTAUTH_URL || null,
    hasGeminiKey: Boolean(getGeminiApiKey()),
    hasPineconeKey: Boolean(process.env.PINECONE_API_KEY),
  };

  let aiCheck: { status: string; error?: string } | undefined;
  if (request.nextUrl.searchParams.get("checkAi") === "1") {
    const res = await invokeGeminiSafe("Reply with one word: OK");
    aiCheck = res.text ? { status: "ok" } : { status: "error", error: res.error?.slice(0, 220) };
  }

  try {
    const userCount = await prisma.user.count();
    return NextResponse.json({
      status: "ok",
      database: "connected",
      userCount,
      env: envCheck,
      ...(aiCheck ? { ai: aiCheck } : {}),
    });
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        status: "error",
        database: "disconnected",
        error: sanitizeDbError(raw),
        env: envCheck,
        ...(aiCheck ? { ai: aiCheck } : {}),
      },
      { status: 500 }
    );
  }
}
