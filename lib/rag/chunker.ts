/**
 * Intelligent Document Chunker with Human-Written Note Normalization
 * and Page Number & Section Heading metadata preservation.
 */

export interface DocumentChunk {
  text: string;
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string;
  tokenCount: number;
}

/**
 * Normalizes human-written notes, lecture scribbles, and messy PDF extracts:
 * - Fixes soft hyphens and word-breaks across lines (e.g. "con-\ncurrent" -> "concurrent")
 * - Normalizes unicode smart quotes, typographic dashes, and bullet points
 * - Cleans irregular spacing and excessive newlines while preserving paragraph structure
 */
export function normalizeHumanWrittenText(raw: string): string {
  if (!raw) return "";
  return raw
    // Normalize line endings
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Remove zero-width spaces & BOM
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    // Normalize typographic quotes and dashes
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    // Rejoin words split across lines by hyphens
    .replace(/(\b[a-zA-Z]{2,})-\n([a-zA-Z]{2,}\b)/g, "$1$2")
    // Normalize bullet styles to standard markdown
    .replace(/^[ \t]*[•●○◆■▪‣–—]\s*/gm, "- ")
    // Normalize excessive whitespace
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits text into ~800 tokens (approx 3200 characters) with ~100 token overlap,
 * tracking page numbers and section headings.
 */
export function chunkDocument(
  text: string,
  options?: {
    chunkSize?: number; // approx chars (default 3200 chars ~ 800 tokens)
    chunkOverlap?: number; // approx chars (default 400 chars ~ 100 tokens)
    pages?: { pageNumber: number; text: string }[];
  }
): DocumentChunk[] {
  const chunkSize = options?.chunkSize || 3200;
  const chunkOverlap = options?.chunkOverlap || 400;

  const chunks: DocumentChunk[] = [];
  let chunkIndex = 0;

  // Heading regex supporting formal chapters as well as human-written student note headers
  const headingRegex =
    /(?:^|\n)(?:#+\s*|CHAPTER\s+\d+|SECTION\s+\d+|Lecture\s+\d+|Topic\s*:|Notes\s*:|Unit\s+\d+|Summary\s*:|[A-Z0-9\s]{4,35}:)([^\n]+)/i;

  // If page-level text is provided (e.g. from PDF parser)
  if (options?.pages && options.pages.length > 0) {
    let currentHeading = "General Overview";

    for (const page of options.pages) {
      const pageText = normalizeHumanWrittenText(page.text);
      if (!pageText) continue;

      // Detect heading in page or notes
      const headingMatch = pageText.match(headingRegex);
      if (headingMatch && headingMatch[1]?.trim()) {
        currentHeading = headingMatch[1].trim().slice(0, 80);
      }

      // Chunk this page
      const pageChunks = splitSingleText(pageText, chunkSize, chunkOverlap);
      for (const pChunk of pageChunks) {
        chunks.push({
          text: pChunk,
          chunkIndex: chunkIndex++,
          pageNumber: page.pageNumber,
          sectionHeading: currentHeading,
          tokenCount: Math.round(pChunk.length / 4),
        });
      }
    }

    if (chunks.length > 0) {
      return chunks;
    }
  }

  // Fallback for plaintext or single continuous text
  const cleanedText = normalizeHumanWrittenText(text);
  let currentHeading = "Introduction";

  const rawChunks = splitSingleText(cleanedText, chunkSize, chunkOverlap);

  for (const cText of rawChunks) {
    // Look for headings
    const headingMatch = cText.match(headingRegex);
    if (headingMatch && headingMatch[1]?.trim()) {
      currentHeading = headingMatch[1].trim().slice(0, 80);
    }

    // Estimate page number from index position if continuous text
    const estimatedPage = Math.max(
      1,
      Math.floor((chunks.length * (chunkSize - chunkOverlap)) / 2500) + 1
    );

    chunks.push({
      text: cText,
      chunkIndex: chunkIndex++,
      pageNumber: estimatedPage,
      sectionHeading: currentHeading,
      tokenCount: Math.round(cText.length / 4),
    });
  }

  return chunks;
}

/**
 * Split text at paragraph, sentence, and natural language boundaries.
 */
function splitSingleText(text: string, chunkSize: number, chunkOverlap: number): string[] {
  const cleaned = text.trim();
  if (cleaned.length <= chunkSize) {
    return cleaned.length > 10 ? [cleaned] : [];
  }

  const result: string[] = [];
  let start = 0;

  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    let chunkEnd = end;

    if (end < cleaned.length) {
      const paragraphBreak = cleaned.lastIndexOf("\n\n", end);
      const sentenceBreak = cleaned.lastIndexOf(". ", end);
      const questionBreak = cleaned.lastIndexOf("? ", end);
      const newlineBreak = cleaned.lastIndexOf("\n", end);

      if (paragraphBreak > start + chunkSize * 0.5) {
        chunkEnd = paragraphBreak + 2;
      } else if (sentenceBreak > start + chunkSize * 0.5) {
        chunkEnd = sentenceBreak + 2;
      } else if (questionBreak > start + chunkSize * 0.5) {
        chunkEnd = questionBreak + 2;
      } else if (newlineBreak > start + chunkSize * 0.5) {
        chunkEnd = newlineBreak + 1;
      }
    }

    const chunk = cleaned.slice(start, chunkEnd).trim();
    if (chunk.length > 20) {
      result.push(chunk);
    }

    start = Math.max(chunkEnd - chunkOverlap, start + 1);
  }

  return result;
}
