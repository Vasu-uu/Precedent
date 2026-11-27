import { makeResolver, type Request } from '@forge/resolver';
import { validateDecisionInput } from '../domain/validateDecisionInput';
import type { IssuePanelApi, LogDecisionPayload } from '../shared/api';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { fetchIssueAsUser } from './jiraAccess';
import { toFailure } from './resolverFailure';

function issueKeyFrom(request: Request): string {
  const key: unknown = request.context.extension?.issue?.key;
  if (typeof key !== 'string') throw new Error('The Decisions panel was opened outside a Jira issue.');
  return key;
}

export const handler = makeResolver<IssuePanelApi>({
  async getIssuePanel(request) {
    try {
      const issue = await fetchIssueAsUser(issueKeyFrom(request));
      const decisions = await forgeDecisionRepository().listForTarget(issue.key);
      return { ok: true, data: { issue, decisions, accountId: String(request.context.accountId) } };
    } catch (error) {
      return toFailure(error, "Couldn't load decisions for this issue. Reload the issue to try again.");
    }
  },

  async logDecision(request: Request<LogDecisionPayload>) {
    try {
      const issue = await fetchIssueAsUser(issueKeyFrom(request));
      const payload = (request.payload ?? {}) as Partial<LogDecisionPayload>;
      const quote = typeof payload.quote === 'string' ? payload.quote.trim() : '';
      const requestedProjects = Array.isArray(payload.scope?.projectKeys) ? payload.scope.projectKeys : [];

      const result = validateDecisionInput({
        ...payload,
        scope: {
          ...payload.scope,
          // The issue's project comes first: it's the decision's primary project for listing.
          projectKeys: [issue.projectKey, ...requestedProjects],
        },
        sources: [
          { type: 'jira-issue', url: issue.url, ref: issue.key, ...(quote ? { quote } : {}) },
        ],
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
