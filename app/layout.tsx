import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "RAG Learning Platform — AI Study Platform Grounded in Your Material",
  description:
    "Upload your course documents and textbooks. Master any subject with strictly grounded AI tutor Q&A, source citations, instant chapter summaries, adaptive quizzes, and spaced repetition flashcards.",
  keywords: [
    "RAG Learning Platform",
    "Study Platform",
    "AI Tutor",
    "Grounded QA",
    "Spaced Repetition",
    "Flashcards",
    "Quizzes",
    "Gemini 2.5",
    "Pinecone",
  ],
  openGraph: {
    title: "RAG Learning Platform — AI Study Platform Grounded in Your Material",
    description: "Learn faster from your own textbooks, PDFs, and notes with zero hallucination.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Providers>
          <div className="page-wrapper">
            <Navbar />
            <main style={{ flex: 1 }}>{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
