import { beforeEach, describe, expect, it } from 'vitest';
import type { Candidate } from '../src/domain/candidate';
import { CandidateError, createCandidateRepository, type CandidateRepository } from '../src/storage/candidateRepository';
import { CANDIDATE_INDEXES, type StoredCandidate } from '../src/storage/entities';
import { inMemoryEntityStore } from './support/inMemoryStores';

const REVIEWER = '5b10ac8d82e05b22cc7d4ef5';

function detection(overrides: Partial<Candidate> = {}): Omit<Candidate, 'id' | 'status' | 'detectedAt'> {
  return {
    sourceType: 'jira-comment',
    sourceRef: 'MER-42',
    sourceTitle: 'Sessions drop during traffic spikes',
    url: 'https://meridian-demo.atlassian.net/browse/MER-42?focusedCommentId=10231',
    excerpt: 'We decided to move session storage to Postgres, because Redis evictions logged people out.',
    highlights: [{ start: 0, end: 13 }],
    detectedPhrases: ['we decided', 'decided to'],
    score: 0.9,
    projectKey: 'MER',
    authorAccountId: '5b10a2844c20165700ede21g',
    ...overrides,
  };
}

describe('candidateRepository', () => {
  let clock: number;
  let store: ReturnType<typeof inMemoryEntityStore<StoredCandidate>>;
  let repo: CandidateRepository;

  beforeEach(() => {
    clock = 1_000;
    store = inMemoryEntityStore<StoredCandidate>(CANDIDATE_INDEXES);
    repo = createCandidateRepository({ candidates: store, now: () => (clock += 10) });
  });

  it('creates, then updates in place when the comment is edited', async () => {
    expect(await repo.recordDetection('jira-comment:10231', detection())).toBe('created');
    const firstSeen = (await repo.get('jira-comment:10231'))!.detectedAt;
    expect(await repo.recordDetection('jira-comment:10231', detection({ score: 0.95 }))).toBe('updated');
    const updated = (await repo.get('jira-comment:10231'))!;
    expect(updated.score).toBe(0.95);
    expect(updated.detectedAt).toBe(firstSeen);
  });

  it('removes an open candidate when an edit takes the decision language out', async () => {
    await repo.recordDetection('jira-comment:10231', detection());
    expect(await repo.recordDetection('jira-comment:10231', undefined)).toBe('removed');
    expect(await repo.get('jira-comment:10231')).toBeUndefined();
    expect(await repo.recordDetection('jira-comment:999', undefined)).toBe('ignored');
  });

  it('never reopens or overwrites a reviewed candidate', async () => {
    await repo.recordDetection('jira-comment:10231', detection());
    await repo.dismiss('jira-comment:10231', REVIEWER);
    expect(await repo.recordDetection('jira-comment:10231', detection({ score: 0.99 }))).toBe('kept-reviewed');
    expect(await repo.recordDetection('jira-comment:10231', undefined)).toBe('kept-reviewed');
    expect((await repo.get('jira-comment:10231'))!.status).toBe('dismissed');
  });

  it('lists the open queue for a project by score, highest first', async () => {
    await repo.recordDetection('jira-comment:1', detection({ score: 0.7 }));
    await repo.recordDetection('jira-comment:2', detection({ score: 0.95 }));
    await repo.recordDetection('jira-comment:3', detection({ score: 0.8, projectKey: 'OPS' }));
    await repo.recordDetection('jira-comment:4', detection({ score: 0.9 }));
    await repo.dismiss('jira-comment:4', REVIEWER);
    expect((await repo.listOpenForProject('MER')).map((c) => c.id)).toEqual(['jira-comment:2', 'jira-comment:1']);
  });

  it('lists open candidates for one issue', async () => {
    await repo.recordDetection('jira-comment:1', detection());
    await repo.recordDetection('jira-comment:2', detection({ sourceRef: 'MER-7' }));
    expect((await repo.listOpenForSource('MER-42')).map((c) => c.id)).toEqual(['jira-comment:1']);
  });

  it('dismisses with undo, and records who reviewed it', async () => {
    await repo.recordDetection('jira-comment:1', detection());
    const dismissed = await repo.dismiss('jira-comment:1', REVIEWER);
    expect(dismissed).toMatchObject({ status: 'dismissed', reviewedBy: REVIEWER });
    const reopened = await repo.reopen('jira-comment:1');
    expect(reopened.status).toBe('open');
    expect(reopened.reviewedBy).toBeUndefined();
  });

  it('refuses to review twice or restore a confirmed candidate', async () => {
    await repo.recordDetection('jira-comment:1', detection());
    await repo.markConfirmed('jira-comment:1', REVIEWER, 'DEC-3');
    await expect(repo.requireOpen('jira-comment:1')).rejects.toBeInstanceOf(CandidateError);
    await expect(repo.dismiss('jira-comment:1', REVIEWER)).rejects.toBeInstanceOf(CandidateError);
    await expect(repo.reopen('jira-comment:1')).rejects.toBeInstanceOf(CandidateError);
    expect((await repo.get('jira-comment:1'))!.decisionKey).toBe('DEC-3');
  });

  it('reports a missing candidate clearly', async () => {
    await expect(repo.dismiss('jira-comment:404', REVIEWER)).rejects.toThrow(/no longer exists/);
  });
});
