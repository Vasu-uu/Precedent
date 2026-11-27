import api, { route } from '@forge/api';
import type { Request } from '@forge/resolver';
import type { Candidate } from '../domain/candidate';
import { LIMITS } from '../domain/validateDecisionInput';
import { draftFromExcerpt } from '../detection/draftFromExcerpt';
import type { CandidateReviewApi, ConfirmationDraft } from '../shared/api';
import { forgeCandidateRepository } from '../storage/forgeCandidateRepository';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { buildDecisionInput } from './buildDecisionInput';
import { AccessError, fetchIssueAsUser } from './jiraAccess';
import { toFailure } from './resolverFailure';

async function assertPageAccess(pageId: string): Promise<void> {
  const response = await api
    .asUser()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: { Accept: 'application/json' } });
  if (response.status === 404 || response.status === 403) {
    throw new AccessError("You don't have access to the Confluence page this came from.");
  }
  if (!response.ok) throw new Error(`Confluence returned ${response.status} for page ${pageId}.`);
}

/** Confirms the reviewer can see the comment's issue or the page, and returns the issue's fields if any. */
async function checkSourceAccess(candidate: Candidate) {
  if (candidate.sourceType === 'jira-comment') return fetchIssueAsUser(candidate.sourceRef);
  await assertPageAccess(candidate.sourceRef);
  return undefined;
}

/**
 * Review resolvers shared by the project page and the issue panel. `inScope` limits each surface
 * to its own candidates: the project page to its project, the issue panel to its issue.
 */
export function candidateReviewHandlers(
  inScope: (request: Request, candidate: Candidate) => Promise<boolean>,
): { [K in keyof CandidateReviewApi]: (request: Request) => Promise<ReturnType<CandidateReviewApi[K]>> } {
  async function loadInScope(request: Request): Promise<Candidate> {
    const id: unknown = request.payload?.candidateId;
    const candidate = typeof id === 'string' ? await forgeCandidateRepository().get(id) : undefined;
    if (!candidate || !(await inScope(request, candidate))) {
      throw new AccessError('That candidate is not part of this queue. Reload to see the current queue.');
    }
    return candidate;
  }

  const actor = (request: Request) => String(request.context.accountId);

  return {
    async prepareConfirmation(request) {
      try {
        const candidate = await loadInScope(request);
        const issue = await checkSourceAccess(candidate);
        const draft = draftFromExcerpt(candidate.excerpt, candidate.sourceTitle);
        const result: ConfirmationDraft = {
          candidate,
          values: {
            ...draft,
            components: issue?.components ?? [],
            labels: issue?.labels ?? [],
            quote: candidate.excerpt.slice(0, LIMITS.quote),
          },
          componentOptions: issue?.components ?? [],
          labelOptions: issue?.labels ?? [],
        };
        return { ok: true, draft: result };
      } catch (error) {
        return toFailure(error, "Couldn't open this candidate. Try again.");
      }
    },

    async confirmCandidate(request) {
      try {
        const candidates = forgeCandidateRepository();
        const candidate = await loadInScope(request);
        await candidates.requireOpen(candidate.id);
        await checkSourceAccess(candidate);

        const result = buildDecisionInput(request.payload?.values, candidate.projectKey, {
          type: candidate.sourceType,
          url: candidate.url,
          ref: candidate.sourceRef,
          fallbackQuote: candidate.excerpt.slice(0, LIMITS.quote),
        });
        if (!result.ok) return { ok: false, message: 'Check the highlighted fields.', fieldErrors: result.errors };

        const decision = await forgeDecisionRepository().create(result.value, {
          confirmedBy: actor(request),
          createdFrom: 'candidate',
        });
        await candidates.markConfirmed(candidate.id, actor(request), decision.key);
        return { ok: true, decision };
      } catch (error) {
        return toFailure(error, "Couldn't confirm the decision. Try again in a moment.");
      }
    },

    async dismissCandidate(request) {
      try {
        const candidate = await loadInScope(request);
        return { ok: true, candidate: await forgeCandidateRepository().dismiss(candidate.id, actor(request)) };
      } catch (error) {
        return toFailure(error, "Couldn't dismiss the candidate. Try again.");
      }
    },

    async restoreCandidate(request) {
      try {
        const candidate = await loadInScope(request);
        return { ok: true, candidate: await forgeCandidateRepository().reopen(candidate.id) };
      } catch (error) {
        return toFailure(error, "Couldn't restore the candidate. Try again.");
      }
    },
  };
}
