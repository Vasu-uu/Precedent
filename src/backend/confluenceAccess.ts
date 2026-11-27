import api, { route } from '@forge/api';
import { AccessError } from './jiraAccess';

export interface PageSummary {
  id: string;
  title: string;
  url: string;
}

/** Reads the page as the current user, which also confirms they can see it. */
export async function fetchPageAsUser(pageId: string): Promise<PageSummary> {
  const response = await api
    .asUser()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: { Accept: 'application/json' } });
  if (response.status === 404 || response.status === 403) {
    throw new AccessError("You don't have access to this Confluence page.");
  }
  if (!response.ok) throw new Error(`Confluence returned ${response.status} for page ${pageId}.`);
  const page = (await response.json()) as { id: string; title?: string; _links?: { base?: string; webui?: string } };
  if (!page._links?.base || !page._links.webui) throw new Error(`Page ${pageId} has no web link.`);
  return { id: String(page.id), title: page.title ?? '', url: `${page._links.base}${page._links.webui}` };
}
