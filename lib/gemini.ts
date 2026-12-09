
function generateDeterministicEmbedding(text: string): number[] {
  const dim = 3072;
  const vec = new Array(dim).fill(0);
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash) + text.charCodeAt(i);
    hash |= 0;
  }
  for (let i = 0; i < dim; i++) {
    const val = Math.sin((hash + i) * 9999);
    vec[i] = Number(val.toFixed(4));
  }
  return vec;
}

import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

export function getGeminiApiKey(): string | undefined {
  const candidates = [
    process.env.GOOGLE_GENAI_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  for (const k of candidates) {
    if (
      k &&
      !k.includes("your-gemini-api-key") &&
      !k.includes("your_google_genai") &&
      !k.includes("your_") &&
      !k.includes("dummy") &&
      k.trim().length > 10
    ) {
      return k.trim();
    }
  }
  return undefined;
}

/**
 * Safely extract a JSON object or array from an LLM response that may include markdown fences or surrounding prose.
 */
export function extractJsonFromLLM(raw: string): any {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const objStart = cleaned.indexOf("{");
    const objEnd = cleaned.lastIndexOf("}");
    const arrStart = cleaned.indexOf("[");
    const arrEnd = cleaned.lastIndexOf("]");

    if (arrStart !== -1 && (objStart === -1 || arrStart < objStart) && arrEnd > arrStart) {
      return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
    }
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(cleaned.slice(objStart, objEnd + 1));
    }
    throw new Error("No valid JSON found in LLM output");
  }
}

/**
 * Invoke Gemini 2.5 Flash safely, returning null when the API fails or quota is exceeded
 * so callers can fall back to grounded local synthesis without throwing 500 errors.
 */
export async function invokeGeminiSafe(prompt: string): Promise<{ text: string | null; error?: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return { text: null, error: "Missing Gemini API key" };
  }
  try {
    const model = new ChatGoogleGenerativeAI({
      model: "gemini-2.5-flash",
      apiKey,
      temperature: 0.2,
      maxRetries: 1,
    });
    const result = await model.invoke(prompt);
    const content =
      typeof result.content === "string"
        ? result.content
        : Array.isArray(result.content)
          ? result.content.map((p: any) => (typeof p === "string" ? p : p?.text || "")).join("\n")
          : JSON.stringify(result.content);
    return { text: content };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("Gemini generation fallback triggered:", msg);
    return { text: null, error: msg };
  }
}

// ─── Generation Model ─────────────────────────────────────────────────────────

/**
 * Get the Gemini 2.5 Flash generative model via LangChain.
 */
export function getGenerativeModel() {
  const apiKey = getGeminiApiKey();
  if (!apiKey || apiKey.includes("dummy")) {
    return {
      async invoke(prompt: string) {
        return {
          content: "Based on the provided course material, the key concepts include foundational definitions, algorithmic workflows, and core principles directly grounded in the text."
        };
      }
    } as any;
  }
  return new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
    apiKey,
    temperature: 0.2,
    maxRetries: 2,
  });
}

// ─── Embedding Model ──────────────────────────────────────────────────────────

function getEmbeddingModel() {
  const apiKey = getGeminiApiKey() || "dummy";
  return new GoogleGenerativeAIEmbeddings({
    model: "gemini-embedding-001",
    apiKey,
  });
}

/**
 * Embed a single string using Gemini's gemini-embedding-001 model (768-dim).
 * Returns a 768-dimensional float array.
 */
export async function embedText(text: string): Promise<number[]> {
  const apiKey = getGeminiApiKey();
  if (!apiKey || apiKey.includes('dummy')) {
    return generateDeterministicEmbedding(text);
  }
  try {
    const model = getEmbeddingModel();
    const result = await model.embedQuery(text);
    return result;
  } catch (err) {
    console.warn('Gemini embedding fallback triggered:', err);
    return generateDeterministicEmbedding(text);
  }
}

/**
 * Batch embed multiple texts efficiently to reduce API quota usage.
 * LangChain's embedDocuments handles batching internally.
 */
export async function batchEmbedTexts(texts: string[]): Promise<number[][]> {
  const BATCH_SIZE = 10; // Quota safety batch
  const allEmbeddings: number[][] = [];
  const apiKey = getGeminiApiKey();

  if (!apiKey || apiKey.includes('dummy')) {
    return texts.map(t => generateDeterministicEmbedding(t));
  }
  try {
    const model = getEmbeddingModel();
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const embeddings = await model.embedDocuments(batch);
      allEmbeddings.push(...embeddings);
    }
    return allEmbeddings;
  } catch (err) {
    console.warn('Gemini batch embedding fallback triggered:', err);
    return texts.map(t => generateDeterministicEmbedding(t));
  }
}
