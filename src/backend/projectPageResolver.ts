import { makeResolver, type Request } from '@forge/resolver';
import { DECISION_STATUSES, type Decision, type DecisionStatus } from '../domain/decision';
import { rankDecisions } from '../ranking/rankDecisions';
import type { ProjectPageApi } from '../shared/api';
import { MAX_PROJECT_DECISIONS } from '../storage/decisionRepository';
import { forgeCandidateRepository } from '../storage/forgeCandidateRepository';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { candidateReviewHandlers } from './candidateReview';
import { AccessError, assertProjectAccess } from './jiraAccess';
import { toFailure } from './resolverFailure';

async function projectKeyFrom(request: Request): Promise<string> {
  const key: unknown = request.context.extension?.project?.key;
  if (typeof key !== 'string') throw new Error('The decision log was opened outside a Jira project.');
  await assertProjectAccess(key);
  return key;
}

function asStatus(value: unknown): DecisionStatus | undefined {
  return (DECISION_STATUSES as readonly unknown[]).includes(value) ? (value as DecisionStatus) : undefined;
}

/** Status changes are limited to decisions scoped to the project the page belongs to. */
async function loadInProject(key: unknown, projectKey: string): Promise<Decision> {
  const decision = typeof key === 'string' ? await forgeDecisionRepository().get(key) : undefined;
  if (!decision || !decision.scope.projectKeys.includes(projectKey)) {
    throw new AccessError(`${String(key)} isn't a decision in ${projectKey}.`);
  }
  return decision;
}

export const handler = makeResolver<ProjectPageApi>({
  ...candidateReviewHandlers(async (request, candidate) => candidate.projectKey === (await projectKeyFrom(request))),

  async listCandidates(request) {
    try {
      const projectKey = await projectKeyFrom(request);
      return { ok: true, candidates: await forgeCandidateRepository().listOpenForProject(projectKey) };
    } catch (error) {
      return toFailure(error, "Couldn't load the review queue. Reload the page to try again.");
    }
  },

  async listDecisions(request) {
    try {
      const projectKey = await projectKeyFrom(request);
      const payload = request.payload ?? { query: '' };
      const decisions = await forgeDecisionRepository().listForProject(projectKey, asStatus(payload.status));
      const ranked = rankDecisions(decisions, {
        text: typeof payload.query === 'string' ? payload.query : '',
        projectKey,
        now: Date.now(),
      });
      return {
        ok: true,
        decisions: ranked.map((r) => r.decision),
        truncated: decisions.length >= MAX_PROJECT_DECISIONS,
      };
    } catch (error) {
      return toFailure(error, "Couldn't load the decision log. Reload the page to try again.");
    }
  },

  async listReplacementOptions(request) {
    try {
      const projectKey = await projectKeyFrom(request);
      const current = await loadInProject(request.payload?.key, projectKey);
      const accepted = await forgeDecisionRepository().listForProject(projectKey, 'accepted');
      return { ok: true, decisions: accepted.filter((d) => d.key !== current.key) };
    } catch (error) {
      return toFailure(error, "Couldn't load decisions to choose from. Try again.");
    }
  },

  async supersedeDecision(request) {
    try {
      const projectKey = await projectKeyFrom(request);
      const current = await loadInProject(request.payload?.key, projectKey);
      const replacement = await loadInProject(request.payload?.replacementKey, projectKey);
      const decision = await forgeDecisionRepository().supersede(
        current.key,
        replacement.key,
        String(request.context.accountId),
      );
      return { ok: true, decision };
    } catch (error) {
      return toFailure(error, "Couldn't mark the decision as superseded. Try again.");
    }
  },

  async reverseDecision(request) {
    try {
      const projectKey = await projectKeyFrom(request);
      const current = await loadInProject(request.payload?.key, projectKey);
      const decision = await forgeDecisionRepository().reverse(current.key, String(request.context.accountId));
      return { ok: true, decision };
    } catch (error) {
      return toFailure(error, "Couldn't mark the decision as reversed. Try again.");
    }
  },
});
