import { beforeEach, describe, expect, it } from 'vitest';
import {
  createDecisionRepository,
  DecisionError,
  linkTargets,
  type DecisionRepository,
} from '../src/storage/decisionRepository';
import {
  DECISION_INDEXES,
  DECISION_LINK_INDEXES,
  type DecisionLink,
  type StoredDecision,
} from '../src/storage/entities';
import { inMemoryCounterStore, inMemoryEntityStore } from './support/inMemoryStores';
import { paginationDecision, sessionStorageDecision } from './support/fixtures';

const ACTOR = '5b10a2844c20165700ede21g';

describe('decisionRepository', () => {
  let clock: number;
  let decisions: ReturnType<typeof inMemoryEntityStore<StoredDecision>>;
  let links: ReturnType<typeof inMemoryEntityStore<DecisionLink>>;
  let sequence: ReturnType<typeof inMemoryCounterStore>;
  let repo: DecisionRepository;

  beforeEach(() => {
    clock = 1_000;
    decisions = inMemoryEntityStore<StoredDecision>(DECISION_INDEXES);
    links = inMemoryEntityStore<DecisionLink>(DECISION_LINK_INDEXES);
    sequence = inMemoryCounterStore();
    repo = createDecisionRepository({ decisions, links, sequence, now: () => (clock += 10) });
  });

  const log = (input = sessionStorageDecision()) =>
    repo.create(input, { confirmedBy: ACTOR, createdFrom: 'manual' });

  it('numbers decisions per site starting at DEC-1', async () => {
    const first = await log();
    const second = await log(paginationDecision());
    expect([first.key, second.key]).toEqual(['DEC-1', 'DEC-2']);
    expect(first.status).toBe('accepted');
    expect(sequence.value()).toBe(2);
  });

  it('skips keys that are already taken when the counter lags behind', async () => {
    await log();
    await sequence.raiseTo(0);
    const lagging = createDecisionRepository({ decisions, links, sequence: inMemoryCounterStore(), now: () => 5 });
    const next = await lagging.create(paginationDecision(), { confirmedBy: ACTOR, createdFrom: 'manual' });
    expect(next.key).toBe('DEC-2');
  });

  it('round-trips a decision through storage', async () => {
    const created = await log();
    expect(await repo.get('DEC-1')).toEqual(created);
    expect(decisions.records.get('DEC-1')?.projectKey).toBe('MER');
  });

  it('returns undefined for unknown or malformed keys', async () => {
    expect(await repo.get('DEC-99')).toBeUndefined();
    expect(await repo.get('../etc')).toBeUndefined();
  });

  it('lists project decisions newest first and filters by status', async () => {
    await log();
    await log(paginationDecision());
    await log(sessionStorageDecision({ scope: { projectKeys: ['OPS'], components: [], labels: [] } }));
    await repo.reverse('DEC-1', ACTOR);

    const all = await repo.listForProject('MER');
    expect(all.map((d) => d.key)).toEqual(['DEC-1', 'DEC-2']);

    const accepted = await repo.listForProject('MER', 'accepted');
    expect(accepted.map((d) => d.key)).toEqual(['DEC-2']);
  });

  it('lists every project newest first and fetches by key', async () => {
    await log();
    await log(sessionStorageDecision({ scope: { projectKeys: ['OPS'], components: [], labels: [] } }));
    expect((await repo.listRecent()).map((d) => d.key)).toEqual(['DEC-2', 'DEC-1']);
    expect((await repo.getMany(['DEC-2', 'DEC-9', 'bad'])).map((d) => d.key)).toEqual(['DEC-2']);
  });

  it('pages through more than one index page', async () => {
    for (let i = 0; i < 130; i += 1) await log();
    expect(await repo.listForProject('MER')).toHaveLength(130);
  });

  it('finds decisions by linked issue and Confluence page', async () => {
    await log();
    await log(paginationDecision());
    expect((await repo.listForTarget('MER-42')).map((d) => d.key)).toEqual(['DEC-1']);
    expect((await repo.listForTarget('confluence-page:98321')).map((d) => d.key)).toEqual(['DEC-2']);
    expect(await repo.listForTarget('MER-7')).toEqual([]);
  });

  it('supersedes a decision and records who did it', async () => {
    await log();
    await log(paginationDecision());
    const superseded = await repo.supersede('DEC-1', 'DEC-2', ACTOR);
    expect(superseded).toMatchObject({ status: 'superseded', supersededBy: 'DEC-2', statusChangedBy: ACTOR });
    expect((await repo.get('DEC-1'))?.supersededBy).toBe('DEC-2');
  });

  it('refuses invalid status changes', async () => {
    await log();
    await log(paginationDecision());
    await expect(repo.supersede('DEC-1', 'DEC-1', ACTOR)).rejects.toBeInstanceOf(DecisionError);
    await expect(repo.supersede('DEC-1', 'DEC-9', ACTOR)).rejects.toMatchObject({ code: 'not-found' });

    await repo.reverse('DEC-2', ACTOR);
    await expect(repo.supersede('DEC-1', 'DEC-2', ACTOR)).rejects.toMatchObject({ code: 'invalid-transition' });
    await expect(repo.reverse('DEC-2', ACTOR)).rejects.toMatchObject({ code: 'invalid-transition' });
  });
});

describe('decisionRepository change hook', () => {
  it('reports creates and status changes so hints can be refreshed', async () => {
    const changed: string[] = [];
    const repo = createDecisionRepository({
      decisions: inMemoryEntityStore<StoredDecision>(DECISION_INDEXES),
      links: inMemoryEntityStore<DecisionLink>(DECISION_LINK_INDEXES),
      sequence: inMemoryCounterStore(),
      now: () => 1,
      onChanged: async (d) => {
        changed.push(`${d.key}:${d.status}`);
      },
    });
    await repo.create(sessionStorageDecision(), { confirmedBy: ACTOR, createdFrom: 'manual' });
    await repo.reverse('DEC-1', ACTOR);
    expect(changed).toEqual(['DEC-1:accepted', 'DEC-1:reversed']);
  });
});

describe('linkTargets', () => {
  it('links Jira and Confluence sources and ignores the rest', () => {
    expect(
      linkTargets({
        sources: [
          { type: 'jira-issue', url: 'https://x.atlassian.net/browse/MER-1', ref: 'MER-1' },
          { type: 'jira-comment', url: 'https://x.atlassian.net/browse/MER-1?focusedCommentId=1', ref: 'MER-1' },
          { type: 'confluence-page', url: 'https://x.atlassian.net/wiki/pages/5', ref: '5' },
          { type: 'pull-request', url: 'https://bitbucket.org/meridian/api/pull-requests/12', ref: 'api#12' },
        ],
      }),
    ).toEqual(['MER-1', 'confluence-page:5']);
  });
});
