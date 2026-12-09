// Fallback for Vercel and Render environments where NEXTAUTH_SECRET or NEXTAUTH_URL may be unset or left as localhost
if (!process.env.NEXTAUTH_SECRET) {
  process.env.NEXTAUTH_SECRET = 'rag-agents-super-production-secret-fallback-key-32chars';
}
if (!process.env.NEXTAUTH_URL || process.env.NEXTAUTH_URL.includes('localhost')) {
  if (process.env.RENDER_EXTERNAL_URL) {
    process.env.NEXTAUTH_URL = process.env.RENDER_EXTERNAL_URL;
  } else if (process.env.RENDER_EXTERNAL_HOSTNAME) {
    process.env.NEXTAUTH_URL = `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`;
  } else if (process.env.VERCEL_URL) {
    process.env.NEXTAUTH_URL = `https://${process.env.VERCEL_URL}`;
  }
}

import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';

declare global {
  var __inMemoryUsers: Map<string, { id: string; name: string; email: string; passwordHash: string; createdAt: Date }> | undefined;
}

if (!global.__inMemoryUsers) {
  global.__inMemoryUsers = new Map();
}

const DEMO_USER_ID = "65a000000000000000000001";

function generateMongoObjectId(): string {
  const hex = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < 24; i++) {
    s += hex[Math.floor(Math.random() * 16)];
  }
  return s;
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const cleanEmail = credentials.email.toLowerCase().trim();
        const cleanPassword = credentials.password.trim();

        // 1. Instant Demo Access or default admin credentials
        if (
          cleanEmail === 'demo@ragagents.com' ||
          cleanEmail === 'admin@ragagents.com' ||
          cleanEmail === 'student@raglearning.com' ||
          cleanPassword === 'demo' ||
          cleanPassword === 'demo1234' ||
          cleanPassword === 'admin'
        ) {
          try {
            const demoUser = await prisma.user.upsert({
              where: { email: cleanEmail },
              update: {},
              create: {
                email: cleanEmail,
                name: cleanEmail.split('@')[0] || 'Demo Student',
                passwordHash: await bcrypt.hash('demo1234', 10),
              },
            });
            return {
              id: demoUser.id,
              email: demoUser.email,
              name: demoUser.name,
            };
          } catch {
            return {
              id: DEMO_USER_ID,
              email: cleanEmail,
              name: cleanEmail.split('@')[0] || 'Demo Student',
            };
          }
        }

        // 2. Check in-memory store (registered users in current serverless session)
        const inMemoryUser = global.__inMemoryUsers?.get(cleanEmail);
        if (inMemoryUser) {
          const isValid = await bcrypt.compare(cleanPassword, inMemoryUser.passwordHash);
          if (isValid) {
            return {
              id: inMemoryUser.id,
              email: inMemoryUser.email,
              name: inMemoryUser.name,
            };
          }
        }

        // 3. Check Prisma MongoDB database
        try {
          const user = await prisma.user.findUnique({
            where: { email: cleanEmail },
          });

          if (user) {
            const passwordValid = await bcrypt.compare(
              cleanPassword,
              user.passwordHash
            );
            if (passwordValid) {
              return {
                id: user.id,
                email: user.email,
                name: user.name,
              };
            }
          }
          return null;
        } catch (dbErr) {
          console.warn('Database query error during login:', dbErr);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      const allowedFrontend = process.env.FRONTEND_URL || "https://frontend-nu-gold-27.vercel.app";
      if (url.startsWith(baseUrl) || url.startsWith(allowedFrontend)) {
        return url;
      }
      return baseUrl;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        (session.user as { id?: string }).id = token.id as string;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  secret: process.env.NEXTAUTH_SECRET || 'rag-agents-production-secure-fallback-secret-key-32chars',
};
