import type { Candidate } from '../domain/candidate';
import { CANDIDATE_INDEXES, type StoredCandidate } from './entities';
import type { EntityStore } from './entityStore';

export const MAX_QUEUE = 100;

function toCandidate(id: string, stored: StoredCandidate): Candidate {
  return { id, ...stored };
}

function toStored(candidate: Candidate): StoredCandidate {
  const { id: _id, ...rest } = candidate;
  return rest;
}

export class CandidateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CandidateError';
  }
}

export function createCandidateRepository(deps: { candidates: EntityStore<StoredCandidate>; now: () => number }) {
  const { candidates, now } = deps;

  async function load(id: string): Promise<Candidate> {
    const stored = await candidates.get(id);
    if (!stored) throw new CandidateError('That candidate no longer exists. Reload to see the current queue.');
    return toCandidate(id, stored);
  }

  return {
    get: async (id: string) => {
      const stored = await candidates.get(id);
      return stored ? toCandidate(id, stored) : undefined;
    },

    /**
     * Records the latest detection for a comment or page. A reviewed candidate is left alone,
     * so editing a comment never reopens something a person already dismissed or confirmed.
     * Passing undefined removes an open candidate whose text no longer reads as a decision.
     */
    async recordDetection(id: string, detected: Omit<Candidate, 'id' | 'status' | 'detectedAt'> | undefined) {
      const existing = await candidates.get(id);
      if (existing && existing.status !== 'open') return 'kept-reviewed' as const;
      if (!detected) {
        if (existing) await candidates.delete(id);
        return existing ? ('removed' as const) : ('ignored' as const);
      }
      await candidates.put(id, { ...detected, status: 'open', detectedAt: existing?.detectedAt ?? now() });
      return existing ? ('updated' as const) : ('created' as const);
    },

    /** Highest score first. */
    async listOpenForProject(projectKey: string): Promise<Candidate[]> {
      const page = await candidates.queryIndex(CANDIDATE_INDEXES.byProjectStatus.name, {
        partition: [projectKey, 'open'],
        limit: MAX_QUEUE,
        newestFirst: true,
      });
      return page.items.map(({ key, value }) => toCandidate(key, value));
    },

    async listOpenForSource(sourceRef: string): Promise<Candidate[]> {
      const page = await candidates.queryIndex(CANDIDATE_INDEXES.bySourceStatus.name, {
        partition: [sourceRef, 'open'],
        limit: MAX_QUEUE,
        newestFirst: true,
      });
      return page.items
        .map(({ key, value }) => toCandidate(key, value))
        .sort((a, b) => b.score - a.score);
    },

    async dismiss(id: string, actor: string): Promise<Candidate> {
      const candidate = await load(id);
      if (candidate.status !== 'open') throw new CandidateError('This candidate was already reviewed.');
      const updated: Candidate = { ...candidate, status: 'dismissed', reviewedBy: actor, reviewedAt: now() };
      await candidates.put(id, toStored(updated));
      return updated;
    },

    /** Undo for a dismissal. Confirmed candidates can't be reopened: their decision already exists. */
    async reopen(id: string): Promise<Candidate> {
      const candidate = await load(id);
      if (candidate.status !== 'dismissed') throw new CandidateError('Only dismissed candidates can be restored.');
      const { reviewedBy: _by, reviewedAt: _at, ...rest } = candidate;
      const reopened: Candidate = { ...rest, status: 'open' };
      await candidates.put(id, toStored(reopened));
      return reopened;
    },

    async markConfirmed(id: string, actor: string, decisionKey: string): Promise<Candidate> {
      const candidate = await load(id);
      const updated: Candidate = {
        ...candidate,
        status: 'confirmed',
        reviewedBy: actor,
        reviewedAt: now(),
        decisionKey,
      };
      await candidates.put(id, toStored(updated));
      return updated;
    },

    /** Throws unless the candidate is still open, so two reviewers can't both confirm it. */
    async requireOpen(id: string): Promise<Candidate> {
      const candidate = await load(id);
      if (candidate.status !== 'open') throw new CandidateError('This candidate was already reviewed.');
      return candidate;
    },
  };
}

export type CandidateRepository = ReturnType<typeof createCandidateRepository>;
