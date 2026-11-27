import { makeResolver, type Request } from '@forge/resolver';
import type { BylineApi } from '../shared/api';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { buildDecisionInput } from './buildDecisionInput';
import { fetchPageAsUser } from './confluenceAccess';
import { AccessError, assertProjectAccess } from './jiraAccess';
import { toFailure } from './resolverFailure';

function pageFrom(request: Request): { pageId: string; spaceKey: string } {
  const pageId: unknown = request.context.extension?.content?.id;
  const spaceKey: unknown = request.context.extension?.space?.key;
  if (typeof pageId !== 'string' || typeof spaceKey !== 'string') {
    throw new Error('The Decisions byline was opened outside a Confluence page.');
  }
  return { pageId, spaceKey };
}

/** Decisions from a page are filed under the Jira project whose key matches the space, if the user can see it. */
async function matchingProject(spaceKey: string): Promise<string | undefined> {
  const projectKey = spaceKey.toUpperCase();
  try {
    await assertProjectAccess(projectKey);
    return projectKey;
  } catch (error) {
    if (error instanceof AccessError) return undefined;
    throw error;
  }
}

export const handler = makeResolver<BylineApi>({
  async getByline(request) {
    try {
      const { pageId, spaceKey } = pageFrom(request);
      const page = await fetchPageAsUser(pageId);
      const [decisions, projectKey] = await Promise.all([
        forgeDecisionRepository().listForTarget(`confluence-page:${page.id}`),
        matchingProject(spaceKey),
      ]);
      return {
        ok: true,
        data: {
          page: { ...page, spaceKey },
          decisions,
          ...(projectKey ? { projectKey } : {}),
          accountId: String(request.context.accountId),
        },
      };
    } catch (error) {
      return toFailure(error, "Couldn't load decisions for this page. Reload the page to try again.");
    }
  },

  async logDecisionFromPage(request) {
    try {
      const { pageId, spaceKey } = pageFrom(request);
      const page = await fetchPageAsUser(pageId);
      const projectKey = await matchingProject(spaceKey);
      if (!projectKey) {
        throw new AccessError(
          `Decisions are filed under a Jira project, and no project you can see has the key ${spaceKey.toUpperCase()}. Log this decision from a Jira issue instead.`,
        );
      }
      const result = buildDecisionInput(request.payload, projectKey, {
        type: 'confluence-page',
        url: page.url,
        ref: page.id,
      });
      if (!result.ok) return { ok: false, message: 'Check the highlighted fields.', fieldErrors: result.errors };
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
