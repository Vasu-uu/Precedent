import { describe, expect, it } from 'vitest';
import { THRESHOLD } from '../src/detection/decisionPhrases';
import { detectCandidate } from '../src/detection/detectCandidate';
import { draftFromExcerpt } from '../src/detection/draftFromExcerpt';
import { splitSentences } from '../src/detection/sentences';

const member = { authorIsOwner: false };
const owner = { authorIsOwner: true };

const POSITIVES: Array<[string, string]> = [
  [
    'sessions to Postgres',
    'After the March incident we decided to move session storage from Redis to Postgres, because evictions kept logging people out and we already have PITR on the main cluster.',
  ],
  [
    'cursor pagination',
    "Let's go with cursor-based pagination for every list endpoint in the public API, since offset paging skips bookings that are inserted while a client is crawling.",
  ],
  [
    'drop API v1',
    'Decision: API v1 is switched off on 30 June 2027. We will email every key that still calls it in January, and v1 gets security fixes only until then.',
  ],
  [
    'Stripe Billing',
    "We've decided against building invoicing in-house. Stripe Billing handles tax and dunning, and rebuilding that would take most of a quarter for no customer-visible gain.",
  ],
  [
    'agreed timezone handling',
    'Talked it through with Priya and Tomás: we agreed that all timestamps in the API are UTC with an explicit offset, rather than the account timezone, so clients never have to guess.',
  ],
  [
    'won\'t do recurring holds',
    "We won't do recurring holds in this release. The calendar sync work has to land first, otherwise holds drift out of sync with Google and Outlook.",
  ],
];

const NEGATIVES: Array<[string, string]> = [
  ['meeting logistics', 'We decided to meet at 3pm tomorrow to go through the pagination options.'],
  ['question', 'Should we go with Redis for the rate limiter, or is Postgres fast enough?'],
  ['question ending', 'Are we going with cursor pagination for the admin endpoints too?'],
  ['not decided yet', "We haven't decided whether to drop v1 yet. Need numbers on who still calls it first."],
  ['too short', "Let's go with option B."],
  ['proposal', 'My proposal: maybe we go with Postgres for sessions, thoughts welcome before Friday.'],
  ['no decision language', 'Deployed the new booking service to staging. Latency looks fine, error rate is flat.'],
  ['status update', 'Going with the flow on this one, will update the ticket once QA is done.'],
];

describe('detectCandidate', () => {
  it.each(POSITIVES)('flags a real decision: %s', (_, text) => {
    const detection = detectCandidate(text, member);
    expect(detection).toBeDefined();
    expect(detection!.score).toBeGreaterThanOrEqual(THRESHOLD);
  });

  it.each(NEGATIVES)('ignores a decoy: %s', (_, text) => {
    expect(detectCandidate(text, owner)).toBeUndefined();
  });

  it('highlights the matched phrases inside the excerpt', () => {
    const detection = detectCandidate(POSITIVES[0]![1], member)!;
    const highlighted = detection.highlights.map((h) => detection.excerpt.slice(h.start, h.end));
    expect(highlighted).toEqual(['we decided to']);
    expect(detection.detectedPhrases).toEqual(expect.arrayContaining(['we decided', 'decided to']));
  });

  it('scores the assignee higher than another commenter', () => {
    const text = 'Going with the hosted search index for now, since we have no one to run Elasticsearch.';
    const asMember = detectCandidate(text, member);
    const asOwner = detectCandidate(text, owner);
    expect(asOwner?.score ?? 0).toBeGreaterThan(asMember?.score ?? 0);
  });

  it('picks the decision sentence out of a long comment and keeps its reason', () => {
    const text =
      'Thanks for the benchmarks. I reran them on the larger dataset and saw the same thing. ' +
      'We decided to keep the bookings table unpartitioned. Partitioning by month made the cross-month availability query three times slower. ' +
      'Will close this once the index change is merged.';
    const detection = detectCandidate(text, member)!;
    expect(detection.excerpt).toBe(
      'We decided to keep the bookings table unpartitioned. Partitioning by month made the cross-month availability query three times slower.',
    );
  });

  it('treats line breaks as sentence boundaries for page headings', () => {
    const text = 'Background\nWe decided to keep Stripe Billing because tax handling is already solved there.\nOpen questions';
    expect(detectCandidate(text, member)?.excerpt).toBe(
      'We decided to keep Stripe Billing because tax handling is already solved there.',
    );
  });

  it('caps the excerpt at 300 characters', () => {
    const text = `We decided to ${'keep everything exactly as it is '.repeat(20)}because it works.`;
    expect(detectCandidate(text, owner)!.excerpt.length).toBeLessThanOrEqual(300);
  });

  it('matches curly apostrophes', () => {
    expect(
      detectCandidate('We’ve decided to retire the v1 webhooks because nobody has called them since May.', member),
    ).toBeDefined();
  });

  it('does not match phrases inside other words', () => {
    expect(detectCandidate('Updated the billing address field validation and the madrid office calendar.', owner)).toBeUndefined();
  });
});

describe('splitSentences', () => {
  it('keeps offsets into the original text', () => {
    const text = 'One.  Two? Three';
    const sentences = splitSentences(text);
    expect(sentences.map((s) => s.text)).toEqual(['One.', 'Two?', 'Three']);
    for (const s of sentences) expect(text.slice(s.start, s.end)).toBe(s.text);
  });
});

describe('draftFromExcerpt', () => {
  it('turns the first sentence into the outcome and the reason into the rationale', () => {
    const draft = draftFromExcerpt(
      'We decided to move session storage to Postgres, because Redis evictions logged people out.',
      'Sessions drop during traffic spikes',
    );
    expect(draft).toEqual({
      title: 'Sessions drop during traffic spikes',
      outcome: 'We decided to move session storage to Postgres, because Redis evictions logged people out.',
      rationale: 'Redis evictions logged people out.',
    });
  });

  it('leaves the rationale empty when no reason is given', () => {
    expect(draftFromExcerpt('Decision: v1 is switched off on 30 June 2027.', 'Retire API v1').rationale).toBe('');
  });

  it('clips long titles on a word boundary', () => {
    const draft = draftFromExcerpt('We decided to ship it.', 'word '.repeat(40));
    expect(draft.title.length).toBeLessThanOrEqual(120);
    expect(draft.title.endsWith('…')).toBe(true);
  });
});
