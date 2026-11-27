import { createCandidateRepository, type CandidateRepository } from './candidateRepository';
import { CANDIDATE_ENTITY, type StoredCandidate } from './entities';
import { kvsEntityStore } from './kvsEntityStore';

export function forgeCandidateRepository(): CandidateRepository {
  return createCandidateRepository({
    candidates: kvsEntityStore<StoredCandidate>(CANDIDATE_ENTITY),
    now: Date.now,
  });
}
