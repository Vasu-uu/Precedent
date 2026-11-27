import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Decision } from '../src/domain/decision';
import { createDecisionRepository, type DecisionRepository } from '../src/storage/decisionRepository';
import {
  DECISION_INDEXES,
  DECISION_LINK_INDEXES,
  type DecisionLink,
  type StoredDecision,
} from '../src/storage/entities';
import { inMemoryCounterStore, inMemoryEntityStore } from './support/inMemoryStores';
import { paginationDecision, sessionStorageDecision } from './support/fixtures';

let repository: DecisionRepository;
const HIDDEN_PROJECT = 'SEC';

vi.mock('@forge/api', () => ({ default: {}, route: () => '' }));
vi.mock('../src/storage/forgeDecisionRepository', () => ({ forgeDecisionRepository: () => repository }));
vi.mock('../src/actions/projectVisibility', () => ({
  visibleToUser: async (decisions: Decision[]) => decisions.filter((d) => d.scope.projectKeys[0] !== HIDDEN_PROJECT),
}));
vi.mock('../src/backend/userNames', () => ({
  displayNames: async (ids: string[]) => new Map(ids.map((id) => [id, `Name of ${id.slice(0, 4)}`])),
}));

const { findDecisions, getDecision } = await import('../src/actions/agentActions');

const ACTOR = '5b10a2844c20165700ede21g';

beforeEach(async () => {
  repository = createDecisionRepository({
    decisions: inMemoryEntityStore<StoredDecision>(DECISION_INDEXES),
    links: inMemoryEntityStore<DecisionLink>(DECISION_LINK_INDEXES),
    sequence: inMemoryCounterStore(),
    now: () => Date.parse('2026-11-01T00:00:00Z'),
  });
});

const log = (input = sessionStorageDecision()) => repository.create(input, { confirmedBy: ACTOR, createdFrom: 'manual' });

describe('find-decisions', () => {
  it('says plainly when the site has no decisions at all', async () => {
    const result = await findDecisions({ query: 'why did we move sessions to Postgres' });
    expect(result).toMatchObject({ matches: [], message: expect.stringMatching(/No decisions are recorded/) });
  });

  it('returns the matching decision with status, date, owner name and sources', async () => {
    await log();
    await log(paginationDecision());
    const result = await findDecisions({ query: 'why did we move sessions to Postgres?' });
    expect(result).toMatchObject({
      matches: [
        {
          key: 'DEC-1',
          status: 'accepted',
          decidedOn: '2026-03-18',
          owner: 'Name of 5b10',
          sources: [{ url: 'https://meridian-demo.atlassian.net/browse/MER-42', label: 'MER-42' }],
        },
      ],
    });
  });

  it('reports no match, and labels weak overlaps as nearby, for an unrecorded question', async () => {
    await log();
    const result = (await findDecisions({ query: 'why did we pick Kubernetes for session workers' })) as {
      matches: unknown[];
      nearby: Array<{ key: string }>;
      message?: string;
    };
    expect(result.matches).toEqual([]);
    expect(result.nearby.map((d) => d.key)).toEqual(['DEC-1']);
    expect(result.message).toMatch(/No recorded decision matches/);
  });

  it('hides decisions from projects the user cannot browse', async () => {
    await log(sessionStorageDecision({ scope: { projectKeys: [HIDDEN_PROJECT], components: [], labels: [] } }));
    const result = (await findDecisions({ query: 'session storage postgres' })) as { matches: unknown[] };
    expect(result.matches).toEqual([]);
  });

  it('asks for words when the query has none', async () => {
    expect(await findDecisions({ query: '  why?  ' })).toMatchObject({ message: expect.stringMatching(/few words/) });
  });
});

describe('get-decision', () => {
  it('returns alternatives and the replacing decision for a superseded one', async () => {
    await log();
    await log(paginationDecision());
    await repository.supersede('DEC-1', 'DEC-2', ACTOR);
    const result = (await getDecision({ key: 'dec-1' })) as {
      decision: { status: string; alternatives: unknown[]; supersededBy: string };
      replacedBy: { key: string };
    };
    expect(result.decision).toMatchObject({ status: 'superseded', supersededBy: 'DEC-2' });
    expect(result.decision.alternatives).toHaveLength(2);
    expect(result.replacedBy.key).toBe('DEC-2');
  });

  it('rejects malformed keys and hides inaccessible ones', async () => {
    await log(sessionStorageDecision({ scope: { projectKeys: [HIDDEN_PROJECT], components: [], labels: [] } }));
    expect(await getDecision({ key: 'sessions' })).toMatchObject({ error: expect.stringMatching(/isn't a decision key/) });
    expect(await getDecision({ key: 'DEC-1' })).toMatchObject({ error: expect.stringMatching(/doesn't exist/) });
  });
});
