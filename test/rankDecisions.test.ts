import { describe, expect, it } from 'vitest';
import type { Decision, DecisionInput } from '../src/domain/decision';
import { buildBm25 } from '../src/ranking/bm25';
import { rankDecisions } from '../src/ranking/rankDecisions';
import { tokenize } from '../src/ranking/tokenize';
import { paginationDecision, sessionStorageDecision } from './support/fixtures';

const NOW = Date.parse('2026-11-27T00:00:00Z');

function decision(key: string, input: DecisionInput, extra: Partial<Decision> = {}): Decision {
  return {
    ...input,
    key,
    status: 'accepted',
    confirmedBy: input.owner,
    createdFrom: 'manual',
    createdAt: 0,
    updatedAt: Number(key.slice(4)),
    ...extra,
  };
}

const billing = decision('DEC-3', {
  ...paginationDecision(),
  title: 'Keep invoicing on Stripe Billing',
  outcome: 'Invoices stay on Stripe Billing; we will not build an in-house invoicing service.',
  rationale: 'Tax handling and dunning would take a quarter to rebuild, and Stripe fees are under 0.5% of revenue.',
  alternatives: [{ option: 'In-house invoicing service', whyNot: 'Months of work for no customer-visible gain.' }],
  scope: { projectKeys: ['BIL'], components: ['billing'], labels: [] },
});
const sessions = decision('DEC-1', sessionStorageDecision());
const pagination = decision('DEC-2', paginationDecision());

describe('tokenize', () => {
  it('lower-cases, drops stopwords and folds plurals', () => {
    expect(tokenize('Why did we move Sessions to Postgres?')).toEqual(['move', 'session', 'postgre']);
  });

  it('keeps digits and non-English letters', () => {
    expect(tokenize('API v1 retirée')).toEqual(['api', 'v1', 'retirée']);
  });
});

describe('buildBm25', () => {
  it('scores documents containing rarer terms higher', () => {
    const index = buildBm25([tokenize('redis cache cluster'), tokenize('postgres cluster'), tokenize('cluster')]);
    const [redis, postgres, plain] = index.score(tokenize('redis cluster'));
    expect(redis).toBeGreaterThan(postgres ?? 0);
    expect(postgres).toBeCloseTo(plain ?? 0, 1);
  });

  it('handles an empty corpus', () => {
    expect(buildBm25([]).score(['x'])).toEqual([]);
  });
});

describe('rankDecisions', () => {
  const all = [billing, sessions, pagination];

  it('puts the session storage decision first for a "why" question', () => {
    const ranked = rankDecisions(all, { text: 'why did we move sessions to Postgres?', now: NOW });
    expect(ranked[0]?.decision.key).toBe('DEC-1');
  });

  it('matches words that only appear in rejected alternatives', () => {
    const ranked = rankDecisions(all, { text: 'JWT', now: NOW });
    expect(ranked.map((r) => r.decision.key)).toEqual(['DEC-1']);
  });

  it('returns nothing when no decision shares a word with the query', () => {
    expect(rankDecisions(all, { text: 'kubernetes autoscaling', now: NOW })).toEqual([]);
  });

  it('returns everything newest first for an empty query', () => {
    const ranked = rankDecisions(all, { text: '  ', now: NOW });
    expect(ranked.map((r) => r.decision.key)).toEqual(['DEC-3', 'DEC-2', 'DEC-1']);
  });

  it('ranks a superseded decision below an equally matching accepted one', () => {
    const old = decision('DEC-4', sessionStorageDecision(), { status: 'superseded', supersededBy: 'DEC-1' });
    const ranked = rankDecisions([old, sessions], { text: 'session storage postgres', now: NOW });
    expect(ranked.map((r) => r.decision.key)).toEqual(['DEC-1', 'DEC-4']);
  });

  it('prefers decisions in the same project with overlapping components', () => {
    const otherProject = decision('DEC-5', {
      ...sessionStorageDecision(),
      scope: { projectKeys: ['OPS'], components: [], labels: [] },
    });
    const ranked = rankDecisions([otherProject, sessions], {
      text: 'session storage',
      projectKey: 'MER',
      components: ['auth'],
      now: NOW,
    });
    expect(ranked[0]?.decision.key).toBe('DEC-1');
    expect(ranked[0]!.score).toBeGreaterThan(ranked[1]!.score * 1.3);
  });

  it('prefers recent decisions when the text matches equally', () => {
    const older = decision('DEC-6', sessionStorageDecision({ decidedOn: '2022-01-10' }));
    const ranked = rankDecisions([older, sessions], { text: 'session storage', now: NOW });
    expect(ranked[0]?.decision.key).toBe('DEC-1');
  });
});
