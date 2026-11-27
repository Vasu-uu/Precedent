import type { makeInvoke } from '@forge/bridge';
import type { CandidateReviewApi } from '../shared/api';
import type { ReviewActions } from './components/ReviewQueue';

/** Binds the shared review resolvers. Call once at module level so the object stays stable across renders. */
export function reviewActions(invoke: ReturnType<typeof makeInvoke<CandidateReviewApi>>): ReviewActions {
  return {
    prepare: (candidateId) => invoke('prepareConfirmation', { candidateId }),
    confirm: (candidateId, values) => invoke('confirmCandidate', { candidateId, values }),
    dismiss: (candidateId) => invoke('dismissCandidate', { candidateId }),
    restore: (candidateId) => invoke('restoreCandidate', { candidateId }),
  };
}
