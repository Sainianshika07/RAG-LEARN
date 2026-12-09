import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function sanitizeDbError(raw: string): string {
  // Never leak connection strings or passwords in diagnostics
  return raw
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/gi, "mongodb+srv://<redacted>")
    .slice(0, 220);
}

export async function GET() {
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
    hasGeminiKey: Boolean(process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY),
    hasPineconeKey: Boolean(process.env.PINECONE_API_KEY),
  };

  try {
    const userCount = await prisma.user.count();
    return NextResponse.json({
      status: "ok",
      database: "connected",
      userCount,
      env: envCheck,
    });
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        status: "error",
        database: "disconnected",
        error: sanitizeDbError(raw),
        env: envCheck,
      },
      { status: 500 }
    );
  }
}
