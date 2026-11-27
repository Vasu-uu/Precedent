import { makeResolver, type Request } from '@forge/resolver';
import type { IssuePanelApi } from '../shared/api';
import { forgeCandidateRepository } from '../storage/forgeCandidateRepository';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { buildDecisionInput } from './buildDecisionInput';
import { candidateReviewHandlers } from './candidateReview';
import { relatedDecisionsForPanel } from './issueHints';
import { fetchIssueAsUser } from './jiraAccess';
import { toFailure } from './resolverFailure';

function issueKeyFrom(request: Request): string {
  const key: unknown = request.context.extension?.issue?.key;
  if (typeof key !== 'string') throw new Error('The Decisions panel was opened outside a Jira issue.');
  return key;
}

export const handler = makeResolver<IssuePanelApi>({
  ...candidateReviewHandlers(async (request, candidate) => {
    const issue = await fetchIssueAsUser(issueKeyFrom(request));
    return candidate.sourceType === 'jira-comment' && candidate.sourceRef === issue.key;
  }),

  async getIssuePanel(request) {
    try {
      const issue = await fetchIssueAsUser(issueKeyFrom(request));
      const [decisions, candidates] = await Promise.all([
        forgeDecisionRepository().listForTarget(issue.key),
        forgeCandidateRepository().listOpenForSource(issue.key),
      ]);
      const related = await relatedDecisionsForPanel(issue.key, issue.projectKey, decisions.map((d) => d.key));
      return {
        ok: true,
        data: { issue, decisions, related, candidates, accountId: String(request.context.accountId) },
      };
    } catch (error) {
      return toFailure(error, "Couldn't load decisions for this issue. Reload the issue to try again.");
    }
  },

  async logDecision(request) {
    try {
      const issue = await fetchIssueAsUser(issueKeyFrom(request));
      const result = buildDecisionInput(request.payload, issue.projectKey, {
        type: 'jira-issue',
        url: issue.url,
        ref: issue.key,
      });
      if (!result.ok) {
        return { ok: false, message: 'Check the highlighted fields.', fieldErrors: result.errors };
      }
      const decision = await forgeDecisionRepository().create(result.value, {
        confirmedBy: String(request.context.accountId),
        createdFrom: 'manual',
      });
      return { ok: true, decision };
    } catch (error) {
      return toFailure(error, "Couldn't save the decision. Try again in a moment.");
    }
  },
});
