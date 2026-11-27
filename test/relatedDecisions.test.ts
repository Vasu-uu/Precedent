import { describe, expect, it } from 'vitest';
import type { Decision, DecisionInput } from '../src/domain/decision';
import { relatedDecisions } from '../src/ranking/relatedDecisions';
import { paginationDecision, sessionStorageDecision } from './support/fixtures';

const NOW = Date.parse('2026-11-27T00:00:00Z');

function decision(key: string, input: DecisionInput, extra: Partial<Decision> = {}): Decision {
  return { ...input, key, status: 'accepted', confirmedBy: input.owner, createdFrom: 'manual', createdAt: 0, updatedAt: 0, ...extra };
}

const sessions = decision('DEC-14', sessionStorageDecision());
const pagination = decision('DEC-2', paginationDecision());

describe('relatedDecisions', () => {
  it('surfaces the session storage decision for an issue that quietly reverses it', () => {
    const related = relatedDecisions([pagination, sessions], {
      summary: 'Move session storage back to Redis to cut login latency',
      description: 'Postgres session reads add a few ms on every request. Redis would be faster for sessions.',
      projectKey: 'MER',
      components: ['auth'],
      labels: [],
    }, NOW);
    expect(related.map((r) => r.decision.key)).toEqual(['DEC-14']);
  });

  it('ignores an issue that shares only one ordinary word', () => {
    const related = relatedDecisions([pagination, sessions], {
      summary: 'Fix typo on the storage settings page',
      description: 'The heading says "Storgae".',
      projectKey: 'MER',
      components: [],
      labels: [],
    }, NOW);
    expect(related).toEqual([]);
  });

  it('accepts two shared words when a component matches', () => {
    const related = relatedDecisions([pagination], {
      summary: 'Pagination for webhooks list',
      description: 'Return a cursor like the other endpoints.',
      projectKey: 'MER',
      components: ['public-api'],
      labels: [],
    }, NOW);
    expect(related.map((r) => r.decision.key)).toEqual(['DEC-2']);
  });

  it('skips superseded decisions and ones already linked to the issue', () => {
    const old = decision('DEC-3', sessionStorageDecision(), { status: 'superseded', supersededBy: 'DEC-14' });
    const issue = {
      summary: 'Session storage in Redis again',
      description: 'Revisit Postgres session storage.',
      projectKey: 'MER',
      components: ['auth'],
      labels: [],
    };
    expect(relatedDecisions([old, sessions], issue, NOW).map((r) => r.decision.key)).toEqual(['DEC-14']);
    expect(relatedDecisions([old, sessions], issue, NOW, ['DEC-14'])).toEqual([]);
  });
});
