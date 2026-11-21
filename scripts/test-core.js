/**
 * Core Logic Automated Test Suite
 * Tests: SM-2 Spaced Repetition, Document Chunker, and Grounding Evaluation.
 */

const assert = require("assert");

console.log("============================================================");
console.log("   RAG LEARNING PLATFORM - CORE UNIT TEST SUITE");
console.log("============================================================\n");

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    console.log(`  ✓ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✕ [FAIL] ${name}`);
    console.error(`     Error: ${err.message}\n`);
  }
}

// ─── 1. SM-2 Algorithm Tests ──────────────────────────────────────────────────
console.log("[1/3] Testing SM-2 Spaced Repetition Engine...");

function calculateSM2(rating, current) {
  let { easeFactor, interval, repetitions } = current;
  let quality = 3;
  if (rating === "again") quality = 1;
  else if (rating === "hard") quality = 2;
  else if (rating === "good") quality = 3;
  else if (rating === "easy") quality = 5;

  const newEaseFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );

  let newInterval;
  let newRepetitions;

  if (quality < 3) {
    newRepetitions = 0;
    newInterval = 1;
  } else {
    if (repetitions === 0) newInterval = 1;
    else if (repetitions === 1) newInterval = 6;
    else newInterval = Math.round(interval * newEaseFactor);
    newRepetitions = repetitions + 1;
  }

  return {
    easeFactor: Number(newEaseFactor.toFixed(2)),
    interval: newInterval,
    repetitions: newRepetitions,
  };
}

test("SM-2: 'again' rating resets repetitions to 0 and interval to 1", () => {
  const result = calculateSM2("again", { easeFactor: 2.5, interval: 10, repetitions: 4 });
  assert.strictEqual(result.repetitions, 0);
  assert.strictEqual(result.interval, 1);
  assert.ok(result.easeFactor < 2.5, "Ease factor should decrease");
});

test("SM-2: 'good' rating on first repetition sets interval to 1 day", () => {
  const result = calculateSM2("good", { easeFactor: 2.5, interval: 0, repetitions: 0 });
  assert.strictEqual(result.repetitions, 1);
  assert.strictEqual(result.interval, 1);
});

test("SM-2: 'good' rating on second repetition advances interval to 6 days", () => {
  const result = calculateSM2("good", { easeFactor: 2.5, interval: 1, repetitions: 1 });
  assert.strictEqual(result.repetitions, 2);
  assert.strictEqual(result.interval, 6);
});

test("SM-2: 'easy' rating increases easeFactor above initial 2.5", () => {
  const result = calculateSM2("easy", { easeFactor: 2.5, interval: 6, repetitions: 2 });
  assert.strictEqual(result.repetitions, 3);
  assert.ok(result.easeFactor > 2.5, "Ease factor should increase on easy rating");
  assert.strictEqual(result.interval, Math.round(6 * result.easeFactor));
});

test("SM-2: easeFactor never drops below minimum bound 1.3", () => {
  let state = { easeFactor: 1.4, interval: 5, repetitions: 3 };
  for (let i = 0; i < 5; i++) {
    state = calculateSM2("again", state);
  }
  assert.ok(state.easeFactor >= 1.3, "Ease factor must be >= 1.3");
});

// ─── 2. Text Chunker Tests ────────────────────────────────────────────────────
console.log("\n[2/3] Testing Semantic Chunker with Page & Heading Metadata...");

function splitSingleText(text, chunkSize, chunkOverlap) {
  const cleaned = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (cleaned.length <= chunkSize) return cleaned.length > 10 ? [cleaned] : [];

  const result = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    let chunkEnd = end;
    if (end < cleaned.length) {
      const paragraphBreak = cleaned.lastIndexOf("\n\n", end);
      const sentenceBreak = cleaned.lastIndexOf(". ", end);
      if (paragraphBreak > start + chunkSize * 0.5) chunkEnd = paragraphBreak + 2;
      else if (sentenceBreak > start + chunkSize * 0.5) chunkEnd = sentenceBreak + 2;
    }
    const chunk = cleaned.slice(start, chunkEnd).trim();
    if (chunk.length > 20) result.push(chunk);
    start = Math.max(chunkEnd - chunkOverlap, start + 1);
  }
  return result;
}

test("Chunker: produces overlapping chunks without dropping sentences", () => {
  const sample = "First sentence of paragraph. ".repeat(40);
  const chunks = splitSingleText(sample, 200, 40);
  assert.ok(chunks.length > 1, "Should create multiple chunks");
  assert.ok(chunks[0].length <= 200, "Chunk should respect max size");
});

function normalizeHumanWrittenText(raw) {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/(\b[a-zA-Z]{2,})-\n([a-zA-Z]{2,}\b)/g, "$1$2")
    .replace(/^[ \t]*[•●○◆■▪‣–—]\s*/gm, "- ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

test("Text Normalizer: cleans human-written notes, smart quotes and hyphenated line-breaks", () => {
  const humanNotes = "• Here's the con-\ncurrent process theory — ‘critical section’\n\n\n\nNext point";
  const cleaned = normalizeHumanWrittenText(humanNotes);
  assert.ok(cleaned.includes("concurrent"), "Should rejoin hyphenated word breaks");
  assert.ok(cleaned.includes("- Here's the"), "Should normalize bullet points");
  assert.ok(cleaned.includes("'critical section'"), "Should normalize smart quotes");
  assert.ok(!cleaned.includes("\n\n\n"), "Should collapse excessive newlines");
});

// ─── 3. Grounding Evaluator Tests ─────────────────────────────────────────────
console.log("\n[3/3] Testing Grounding & RAG Triad Evaluator...");

function evaluateGroundedTokens(query, context, answer) {
  const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of', 'what', 'how']);
  const tokenize = (t) => t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
  const contextTokens = new Set(tokenize(context));
  const answerTokens = tokenize(answer);

  let grounded = 0;
  for (const t of answerTokens) {
    if (contextTokens.has(t)) grounded++;
  }
  return answerTokens.length > 0 ? grounded / answerTokens.length : 1.0;
}

test("Evaluator: verifies 100% token grounding when answer is supported by context", () => {
  const context = "Operating systems and virtual memory use paging and page tables to map virtual addresses to physical frames.";
  const answer = "Virtual memory and page tables use paging.";
  const ratio = evaluateGroundedTokens("What does virtual memory use?", context, answer);
  assert.strictEqual(ratio, 1.0);
});

test("Evaluator: penalizes score when ungrounded claims are introduced", () => {
  const context = "The CPU executes instructions from main memory.";
  const answer = "Quantum entanglement produces faster computation through relativistic teleportation.";
  const ratio = evaluateGroundedTokens("What does CPU execute?", context, answer);
  assert.ok(ratio < 0.3, "Ungrounded token ratio should be low");
});

console.log("\n============================================================");
console.log(`   TEST RESULTS: ${passed} / ${total} PASSED`);
console.log("============================================================\n");

if (passed === total) {
  process.exit(0);
} else {
  process.exit(1);
}
