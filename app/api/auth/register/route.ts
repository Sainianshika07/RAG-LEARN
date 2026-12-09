import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

// Shared in-memory fallback cache for serverless instances
declare global {
  var __inMemoryUsers: Map<string, { id: string; name: string; email: string; passwordHash: string; createdAt: Date }> | undefined;
}

if (!global.__inMemoryUsers) {
  global.__inMemoryUsers = new Map();
}

const RegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validated = RegisterSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0].message },
        { status: 400 }
      );
    }

    const { name, email, password } = validated.data;
    const cleanEmail = email.toLowerCase().trim();

    // Save user directly to MongoDB via Prisma
    try {
      const existing = await prisma.user.findUnique({
        where: { email: cleanEmail },
      });

      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: {
          name,
          email: cleanEmail,
          passwordHash,
        },
        select: { id: true, email: true, name: true, createdAt: true },
      });

      // Keep in-memory cache synchronized as well
      global.__inMemoryUsers?.set(cleanEmail, {
        id: user.id,
        name: user.name,
        email: cleanEmail,
        passwordHash,
        createdAt: user.createdAt,
      });

      return NextResponse.json({ user }, { status: 201 });
    } catch (dbErr: unknown) {
      const errCode = (dbErr as { code?: string })?.code;
      if (errCode === "P2002") {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }
      console.error("MongoDB registration error:", dbErr);
      return NextResponse.json(
        {
          error:
            "Unable to save account to MongoDB. Please verify DATABASE_URL and MongoDB Atlas Network Access (0.0.0.0/0).",
        },
        { status: 503 }
      );
    }
  } catch (err) {
    console.error("Registration error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
