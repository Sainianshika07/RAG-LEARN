# RAG Learning Platform — AI-Powered Grounded Study Platform

> An AI study platform where students upload their own learning material and master any subject through strictly grounded Q&A, source citations, instant chapter summaries, adaptive quizzes, spaced-repetition flashcards, and personalized exam study plans.

---

## 🌟 Core Philosophy: 100% Grounded in Your Material

Every answer, summary, quiz question, and flashcard is generated **ONLY** from the student's uploaded textbooks, notes, and lecture slides (retrieval-augmented). If the material does not contain the answer, the AI says so clearly instead of hallucinating.

---

## 🚀 Key Features

### 1. Courses & Isolated Vector Namespaces
- Organize learning material by subject (e.g., *"Operating Systems"*, *"Data Structures"*, *"Neuroscience"*).
- Each course receives an isolated vector namespace in Pinecone (`${userId}_${courseId}`).
- Upload PDF textbooks and plain text notes with real-time status (`processing`, `ready`, `failed`), delete, and re-index options.

### 2. High-Accuracy Ingestion Pipeline (`/api/documents`)
- Text extraction preserving **page numbers** and **section headings** as metadata.
- Semantic chunking (~800 tokens, 100 overlap).
- Vector embeddings generated with **Gemini `gemini-embedding-001`** (768-D) and indexed into Pinecone.
- Offline and quota-resilient fallback to deterministic local 768-D embeddings.

### 3. AI Tutor Chat with Page Citations (`/api/chat`)
- Course-scoped multi-turn conversation with optional single-document filter.
- **3 Adaptive Modes**:
  - 👶 **Explain Simply**: Intuitive analogies and clear, accessible explanations.
  - 🔬 **In-Depth**: Academic rigor, formal definitions, and step-by-step logic.
  - 📝 **Exam-Style**: Structured answers using bullet points, bold key terms, and standard exam rubrics.
- **Traceable Source Citations**: Document name, page number, and similarity score chips. Clicking any citation opens the exact source excerpt.
- Polite refusal when the context lacks the answer.

### 4. Course Summaries & High-Yield Key Points (`/api/summary`)
- Executive multi-paragraph chapter summaries.
- High-yield **Revision Sheet** with numbered key takeaways and source citations.
- Concept and topic breakdown.
- Cached in database for instant re-opening.

### 5. Adaptive Quiz Generator & Instant Scoring (`/api/quiz`)
- Generates **MCQ**, **True/False**, and **Short Answer** questions grounded strictly in course documents.
- Selectable difficulty (*Easy*, *Medium*, *Hard*) and question counts.
- Instant scoring with green/red answer breakdown, detailed explanations, and source page citations.
- History of past attempts and score tracking over time.

### 6. Spaced-Repetition Flashcards (`/api/flashcards`)
- Auto-generates active-recall flashcards from key definitions and mechanisms in the material.
- Interactive 3D flip card review interface.
- SuperMemo **SM-2 Algorithm scheduling**:
  - 🔴 **Again** (1d, resets repetition)
  - 🟠 **Hard** (1d, decreases ease factor)
  - 🟢 **Good** (6d or interval × easeFactor)
  - 🔵 **Easy** (longer interval bonus)
- Real-time tracking of cards due today vs. cards mastered.

### 7. Progress Analytics & Exam Study Plan (`/api/progress`, `/api/study-plan`)
- **Knowledge Gap Analysis**: Automatically detects weak topics (accuracy < 75%) from quiz attempts.
- **"Revise Weak Topics" Button**: Auto-generates a targeted practice quiz focusing exclusively on your weak spots.
- **Day-by-Day Exam Study Plan**: Enter your exam date to generate a realistic schedule with milestones, daily goals, and interactive checkboxes.
- Study streak counter and total study time tracking.

---

## 🛠️ Stack & Architecture

- **Framework**: Next.js 15 (App Router), React 19, TypeScript (Strict Mode)
- **Styling**: Dark glassmorphism design tokens (`globals.css`), Framer Motion
- **AI Models**: Google Gemini 2.5 Flash (`gemini-2.5-flash`), `gemini-embedding-001` (768D)
- **Vector DB**: Pinecone (`@pinecone-database/pinecone`) with namespace isolation
- **Document Parsing**: `pdf-parse` + UTF-8 text decoder
- **Database & ORM**: Prisma ORM v6 with **MongoDB** (MongoDB Atlas / local MongoDB with `@map("_id") @db.ObjectId`)
- **Authentication**: NextAuth.js v4 (Credentials + JWT sessions), `bcryptjs`
- **Validation**: Zod schema validation across all API boundaries

---

## 🏁 Quickstart

### 1. Environment Configuration
Create a `.env` or `.env.local` file:

```env
# MongoDB Atlas Connection String
DATABASE_URL="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/rag_learning?retryWrites=true&w=majority"

NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-32-char-random-secret"

# Google Gemini API Key
GOOGLE_GENAI_API_KEY="your-gemini-api-key"

# Pinecone Vector Store
PINECONE_API_KEY="your-pinecone-api-key"
PINECONE_INDEX_NAME="learn-rag"
```

### 2. Pre-Flight Setup
```bash
node scripts/setup.js
```

Or manually synchronize MongoDB collections & indexes:
```bash
npx prisma db push
```

### 3. Run Unit Tests
```bash
npm test
```

### 4. Start Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### 5. Instant Demo Credentials
- **Email:** `demo@ragagents.com`
- **Password:** `demo1234`

---

## 🚀 Vercel Deployment Notes

1. Connect repository to Vercel.
2. In **Project Settings → Environment Variables**, add:
   - `NEXTAUTH_URL`: `https://your-domain.vercel.app`
   - `NEXTAUTH_SECRET`: Random 32+ character string
   - `GOOGLE_GENAI_API_KEY`: Your Gemini API key
   - `PINECONE_API_KEY`: Your Pinecone API key
   - `PINECONE_INDEX_NAME`: Your index name (e.g., `learn-rag` or `rag-agents`)
3. Point `DATABASE_URL` to your production MongoDB Atlas cluster (`mongodb+srv://...`). Prisma will automatically handle collections and indexes on Atlas.
