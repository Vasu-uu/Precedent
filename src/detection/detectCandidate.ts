import {
  BRIEF_TEXT_PENALTY,
  BRIEF_TEXT_WORDS,
  DECISION_PHRASES,
  EXTRA_PHRASE_BONUS,
  HEDGE_PENALTY,
  HEDGES,
  LOGISTICS_PATTERN,
  LOGISTICS_PENALTY,
  MAX_EXTRA_PHRASE_BONUS,
  OWNER_BONUS,
  QUESTION_OPENERS,
  QUESTION_PENALTY,
  RATIONALE_BONUS,
  RATIONALE_CUES,
  SHORT_TEXT_PENALTY,
  SHORT_TEXT_WORDS,
  THRESHOLD,
} from './decisionPhrases';
import { type Sentence, splitSentences } from './sentences';

export interface Highlight {
  start: number;
  end: number;
}

export interface Detection {
  score: number;
  excerpt: string;
  /** Character ranges in `excerpt` that matched a decision phrase. */
  highlights: Highlight[];
  detectedPhrases: string[];
}

export interface DetectionSignals {
  authorIsOwner: boolean;
}

const MAX_EXCERPT = 300;
const PAIRED_SENTENCE_UNDER = 140;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Apostrophes are normalized before matching, so "we’ve" and "we've" behave the same.
const PHRASE_PATTERNS = DECISION_PHRASES.map(({ phrase, strength }) => ({
  phrase,
  strength,
  pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}(?![\\p{L}\\p{N}])`, 'giu'),
}));

function containsAny(text: string, needles: string[]): boolean {
  return needles.some((needle) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, 'iu').test(text),
  );
}

function sentencePenalty(sentence: string): number {
  const lower = sentence.toLowerCase();
  let penalty = 0;
  if (sentence.trimEnd().endsWith('?') || QUESTION_OPENERS.some((opener) => lower.startsWith(opener))) {
    penalty += QUESTION_PENALTY;
  }
  if (containsAny(lower, HEDGES)) penalty += HEDGE_PENALTY;
  if (LOGISTICS_PATTERN.test(sentence)) penalty += LOGISTICS_PENALTY;
  return penalty;
}

interface Match {
  phrase: string;
  strength: number;
  start: number;
  end: number;
}

function findMatches(text: string): Match[] {
  return PHRASE_PATTERNS.flatMap(({ phrase, strength, pattern }) =>
    [...text.matchAll(pattern)].map((m) => ({
      phrase,
      strength,
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
    })),
  );
}

function buildExcerpt(text: string, sentences: Sentence[], index: number): { start: number; end: number } {
  const sentence = sentences[index]!;
  let end = sentence.end;
  const next = sentences[index + 1];
  // A short decision sentence is often followed by its reason, so include one more,
  // unless it sits on its own line: then the next line is usually a heading or a new point.
  const sameLine = next !== undefined && !text.slice(sentence.end, next.start).includes('\n');
  if (next && sameLine && sentence.text.length < PAIRED_SENTENCE_UNDER && next.end - sentence.start <= MAX_EXCERPT) {
    end = next.end;
  }
  return { start: sentence.start, end: Math.min(end, sentence.start + MAX_EXCERPT) };
}

/**
 * Scores text for decision language. Returns undefined when the best-scoring sentence
 * stays below THRESHOLD, so callers only store high-precision candidates.
 */
export function detectCandidate(rawText: string, signals: DetectionSignals): Detection | undefined {
  const text = rawText
    .replace(/[‘’]/g, "'")
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ ?\n[\n ]*/g, '\n')
    .trim();
  if (text.length === 0) return undefined;

  const matches = findMatches(text);
  if (matches.length === 0) return undefined;

  const sentences = splitSentences(text);
  const sentenceIndexOf = (offset: number) =>
    Math.max(
      0,
      sentences.findIndex((s) => offset >= s.start && offset < s.end),
    );

  let best: { score: number; sentence: number } | undefined;
  for (const match of matches) {
    const sentence = sentenceIndexOf(match.start);
    const score = match.strength - sentencePenalty(sentences[sentence]?.text ?? '');
    if (!best || score > best.score) best = { score, sentence };
  }
  if (!best) return undefined;

  const distinct = [...new Set(matches.map((m) => m.phrase))];
  const words = text.split(/\s+/).length;
  let score = best.score;
  score += Math.min(EXTRA_PHRASE_BONUS * (distinct.length - 1), MAX_EXTRA_PHRASE_BONUS);
  if (containsAny(text, RATIONALE_CUES)) score += RATIONALE_BONUS;
  if (signals.authorIsOwner) score += OWNER_BONUS;
  if (words < SHORT_TEXT_WORDS) score -= SHORT_TEXT_PENALTY;
  else if (words < BRIEF_TEXT_WORDS) score -= BRIEF_TEXT_PENALTY;
  score = Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;

  if (score < THRESHOLD) return undefined;

  const range = buildExcerpt(text, sentences, best.sentence);
  const excerpt = text.slice(range.start, range.end);
  const highlights = matches
    .filter((m) => m.start >= range.start && m.end <= range.end)
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .reduce<Highlight[]>((merged, m) => {
      const h = { start: m.start - range.start, end: m.end - range.start };
      const last = merged[merged.length - 1];
      if (last && h.start < last.end) last.end = Math.max(last.end, h.end);
      else merged.push(h);
      return merged;
    }, []);

  return { score, excerpt, highlights, detectedPhrases: distinct };
}
