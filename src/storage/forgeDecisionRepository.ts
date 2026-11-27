import { createDecisionRepository, type DecisionRepository } from './decisionRepository';
import {
  DECISION_ENTITY,
  DECISION_LINK_ENTITY,
  DECISION_SEQUENCE_KEY,
  type DecisionLink,
  type StoredDecision,
} from './entities';
import { markDecisionsChanged } from './issueHints';
import { kvsCounterStore, kvsEntityStore } from './kvsEntityStore';

export function forgeDecisionRepository(): DecisionRepository {
  return createDecisionRepository({
    decisions: kvsEntityStore<StoredDecision>(DECISION_ENTITY),
    links: kvsEntityStore<DecisionLink>(DECISION_LINK_ENTITY),
    sequence: kvsCounterStore(DECISION_SEQUENCE_KEY),
    now: Date.now,
    onChanged: async (decision) => {
      await Promise.all(decision.scope.projectKeys.map(markDecisionsChanged));
    },
  });
}
