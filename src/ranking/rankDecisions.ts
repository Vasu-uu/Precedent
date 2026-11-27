import type { Decision } from '../domain/decision';
import { buildBm25 } from './bm25';
import { tokenize } from './tokenize';

export interface RankingContext {
  text: string;
  projectKey?: string;
  components?: string[];
  labels?: string[];
  now: number;
}

export interface RankedDecision {
  decision: Decision;
  score: number;
  /** Distinct query words found in the decision. Used to keep weak single-word matches out of hints. */
  matchedTerms: number;
}

const DAY_MS = 86_400_000;
const SAME_PROJECT_BOOST = 1.25;
const SCOPE_OVERLAP_STEP = 0.1;
const MAX_SCOPE_OVERLAP_BOOST = 1.3;
const INACTIVE_STATUS_FACTOR = 0.5;
const RECENCY_WEIGHT = 0.15;

function documentTokens(decision: Decision): string[] {
  // Title and outcome are repeated so they weigh more than long rationale text.
  return tokenize(
    [
      decision.title,
      decision.title,
      decision.outcome,
      decision.outcome,
      decision.rationale,
      ...decision.alternatives.flatMap((alt) => [alt.option, alt.whyNot]),
    ].join(' '),
  );
}

function overlap(a: string[] | undefined, b: string[]): number {
  if (!a || a.length === 0) return 0;
  const wanted = new Set(a.map((item) => item.toLowerCase()));
  return b.filter((item) => wanted.has(item.toLowerCase())).length;
}

function contextBoost(decision: Decision, context: RankingContext): number {
  let boost = 1;
  if (context.projectKey && decision.scope.projectKeys.includes(context.projectKey)) {
    boost *= SAME_PROJECT_BOOST;
  }
  const shared =
    overlap(context.components, decision.scope.components) + overlap(context.labels, decision.scope.labels);
  boost *= Math.min(1 + SCOPE_OVERLAP_STEP * shared, MAX_SCOPE_OVERLAP_BOOST);
  if (decision.status !== 'accepted') boost *= INACTIVE_STATUS_FACTOR;
  const ageDays = Math.max(0, (context.now - Date.parse(`${decision.decidedOn}T00:00:00Z`)) / DAY_MS);
  boost *= 1 + RECENCY_WEIGHT * Math.exp(-ageDays / 365);
  return boost;
}

/**
 * Ranks decisions against free text with BM25, then adjusts for scope, status and age.
 * With no searchable words in the text, returns every decision newest first with score 0.
 * Otherwise only decisions that share at least one word with the text are returned.
 */
export function rankDecisions(decisions: Decision[], context: RankingContext): RankedDecision[] {
  const queryTokens = tokenize(context.text);
  if (queryTokens.length === 0) {
    return [...decisions]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((decision) => ({ decision, score: 0, matchedTerms: 0 }));
  }

  const documents = decisions.map(documentTokens);
  const lexical = buildBm25(documents).score(queryTokens);
  const uniqueQuery = [...new Set(queryTokens)];
  return decisions
    .map((decision, i) => ({ decision, lexical: lexical[i] ?? 0, tokens: new Set(documents[i]) }))
    .filter(({ lexical: score }) => score > 0)
    .map(({ decision, lexical: score, tokens }) => ({
      decision,
      score: score * contextBoost(decision, context),
      matchedTerms: uniqueQuery.filter((token) => tokens.has(token)).length,
    }))
    .sort((a, b) => b.score - a.score || b.decision.updatedAt - a.decision.updatedAt);
}
