import api, { route } from '@forge/api';

const JSON_HEADERS = { headers: { Accept: 'application/json' } };

export interface CommentSource {
  body: string;
  authorAccountId: string;
  /** Comments limited to a role or group are skipped: the queue is visible to the whole project. */
  restricted: boolean;
}

export interface IssueForDetection {
  key: string;
  summary: string;
  projectKey: string;
  assigneeAccountId?: string;
  reporterAccountId?: string;
  siteOrigin: string;
}

export interface PageSource {
  title: string;
  ownerAccountId?: string;
  storage: string;
  url: string;
}

/** Comment as the app. v2 returns the body as wiki markup text rather than ADF. Undefined when deleted. */
export async function readCommentAsApp(issueKey: string, commentId: string): Promise<CommentSource | undefined> {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/2/issue/${issueKey}/comment/${commentId}`, JSON_HEADERS);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Jira returned ${response.status} for comment ${commentId} on ${issueKey}.`);
  const comment = (await response.json()) as {
    body?: string;
    author?: { accountId?: string };
    visibility?: unknown;
  };
  return {
    body: comment.body ?? '',
    authorAccountId: comment.author?.accountId ?? '',
    restricted: comment.visibility !== undefined && comment.visibility !== null,
  };
}

export async function readIssueAsApp(issueKey: string): Promise<IssueForDetection | undefined> {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,project,assignee,reporter`, JSON_HEADERS);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Jira returned ${response.status} for ${issueKey}.`);
  const issue = (await response.json()) as {
    key: string;
    self: string;
    fields: {
      summary?: string;
      project?: { key?: string };
      assignee?: { accountId?: string } | null;
      reporter?: { accountId?: string } | null;
    };
  };
  const projectKey = issue.fields.project?.key;
  if (!projectKey) return undefined;
  return {
    key: issue.key,
    summary: issue.fields.summary ?? '',
    projectKey,
    ...(issue.fields.assignee?.accountId ? { assigneeAccountId: issue.fields.assignee.accountId } : {}),
    ...(issue.fields.reporter?.accountId ? { reporterAccountId: issue.fields.reporter.accountId } : {}),
    siteOrigin: new URL(issue.self).origin,
  };
}

export async function jiraProjectExists(projectKey: string): Promise<boolean> {
  const response = await api.asApp().requestJira(route`/rest/api/3/project/${projectKey}`, JSON_HEADERS);
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`Jira returned ${response.status} for project ${projectKey}.`);
  return true;
}

/** Page as the app. Undefined when the page is gone, restricted, or not a current page. */
export async function readPageAsApp(pageId: string): Promise<PageSource | undefined> {
  const restrictions = await api
    .asApp()
    .requestConfluence(route`/wiki/rest/api/content/${pageId}/restriction/byOperation/read`, JSON_HEADERS);
  if (restrictions.status === 404) return undefined;
  if (!restrictions.ok) throw new Error(`Confluence returned ${restrictions.status} for page ${pageId} restrictions.`);
  const read = (await restrictions.json()) as {
    restrictions?: { user?: { size?: number }; group?: { size?: number } };
  };
  if ((read.restrictions?.user?.size ?? 0) > 0 || (read.restrictions?.group?.size ?? 0) > 0) return undefined;

  const response = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, JSON_HEADERS);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Confluence returned ${response.status} for page ${pageId}.`);
  const page = (await response.json()) as {
    status?: string;
    title?: string;
    ownerId?: string;
    body?: { storage?: { value?: string } };
    _links?: { base?: string; webui?: string };
  };
  if (page.status !== 'current' || !page._links?.base || !page._links.webui) return undefined;
  return {
    title: page.title ?? '',
    ...(page.ownerId ? { ownerAccountId: page.ownerId } : {}),
    storage: page.body?.storage?.value ?? '',
    url: `${page._links.base}${page._links.webui}`,
  };
}
