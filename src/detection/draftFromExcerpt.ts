import { LIMITS } from '../domain/validateDecisionInput';
import { RATIONALE_CUES } from './decisionPhrases';
import { splitSentences } from './sentences';

export interface DecisionDraft {
  title: string;
  outcome: string;
  rationale: string;
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max / 2 ? lastSpace : cut.length)}…`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Prefills the confirm form from a detected excerpt so a reviewer edits rather than types.
 * The first sentence becomes the outcome; whatever follows the first rationale cue becomes the rationale.
 */
export function draftFromExcerpt(excerpt: string, sourceTitle: string): DecisionDraft {
  const first = splitSentences(excerpt)[0]?.text ?? excerpt;

  const lower = excerpt.toLowerCase();
  const cue = RATIONALE_CUES.map((c) => ({ c, at: lower.search(new RegExp(`\\b${c}\\b`)) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  const rationale = cue ? capitalize(excerpt.slice(cue.at + cue.c.length).replace(/^[\s,:;-]+/, '').trim()) : '';

  return {
    title: clip(sourceTitle.trim(), LIMITS.title),
    outcome: clip(first, LIMITS.outcome),
    rationale: clip(rationale, LIMITS.rationale),
  };
}
