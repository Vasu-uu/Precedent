/**
 * Tuning for candidate detection. Every list here is matched case-insensitively on word boundaries.
 * Raise THRESHOLD to make the review queue shorter and stricter.
 */
export const THRESHOLD = 0.6;

export interface DecisionPhrase {
  phrase: string;
  strength: number;
}

export const DECISION_PHRASES: DecisionPhrase[] = [
  { phrase: 'we decided', strength: 0.6 },
  { phrase: "we've decided", strength: 0.6 },
  { phrase: 'we have decided', strength: 0.6 },
  { phrase: 'decided to', strength: 0.5 },
  { phrase: 'decided against', strength: 0.6 },
  { phrase: 'decision:', strength: 0.6 },
  { phrase: 'the decision is', strength: 0.6 },
  { phrase: 'we agreed', strength: 0.55 },
  { phrase: 'agreed to', strength: 0.5 },
  { phrase: 'agreed that', strength: 0.55 },
  { phrase: 'adr', strength: 0.5 },
  { phrase: "let's go with", strength: 0.45 },
  { phrase: 'lets go with', strength: 0.45 },
  { phrase: "we'll go with", strength: 0.5 },
  { phrase: 'we will go with', strength: 0.5 },
  { phrase: 'going with', strength: 0.4 },
  { phrase: 'settled on', strength: 0.5 },
  { phrase: 'opted for', strength: 0.45 },
  { phrase: 'ruled out', strength: 0.45 },
  { phrase: "won't do", strength: 0.45 },
  { phrase: 'will not do', strength: 0.45 },
  { phrase: 'not doing', strength: 0.4 },
];

/** Words that suggest the author explained why. Applied once per text. */
export const RATIONALE_CUES = [
  'because',
  'since',
  'so that',
  'trade-off',
  'tradeoff',
  'given that',
  'due to',
  'instead of',
  'rather than',
  'otherwise',
];
export const RATIONALE_BONUS = 0.2;

/** Bonus when the author is the issue assignee or reporter, or the page owner. */
export const OWNER_BONUS = 0.15;

/** Each extra distinct phrase adds a little, up to a cap. */
export const EXTRA_PHRASE_BONUS = 0.1;
export const MAX_EXTRA_PHRASE_BONUS = 0.2;

/** Very short texts rarely carry a full decision. */
export const SHORT_TEXT_WORDS = 8;
export const SHORT_TEXT_PENALTY = 0.3;
export const BRIEF_TEXT_WORDS = 15;
export const BRIEF_TEXT_PENALTY = 0.1;

/** Applied to the sentence holding the phrase. A question is almost never a decision. */
export const QUESTION_PENALTY = 0.6;
export const QUESTION_OPENERS = ['should we', 'shall we', 'can we', 'could we', 'do we', 'would we', 'what if', 'are we'];

/** Wording that says the decision hasn't been made yet. */
export const HEDGES = [
  "haven't decided",
  'have not decided',
  'not decided',
  'undecided',
  'still deciding',
  'yet to decide',
  'need to decide',
  'until we decide',
  'if we decided',
  'if we go with',
  'maybe',
  'might go with',
  'thinking about',
  'proposal',
  'i propose',
  'suggest we',
];
export const HEDGE_PENALTY = 0.4;

/** Scheduling and logistics: "we decided to meet at 3pm" is not a product decision. */
export const LOGISTICS_PATTERN =
  /\b(meet|meeting|lunch|standup|stand-up|sync|call at|calendar|tomorrow|tonight|next week|\d{1,2}(:\d{2})?\s?(am|pm))\b/i;
export const LOGISTICS_PENALTY = 0.4;
