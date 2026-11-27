import api, { route } from '@forge/api';
import type { IssueSummary } from '../shared/api';

export class AccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessError';
  }
}

interface IssueResponse {
  key: string;
  self: string;
  fields: {
    summary?: string;
    project?: { key?: string };
    components?: Array<{ name?: string }>;
    labels?: string[];
  };
}

/**
 * Reads the issue as the current user, which also confirms they can see it.
 * Decisions live in app storage, so this check is what keeps them scoped to Jira permissions.
 */
export async function fetchIssueAsUser(issueKey: string): Promise<IssueSummary> {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,project,components,labels`, {
      headers: { Accept: 'application/json' },
    });
  if (response.status === 404 || response.status === 403) {
    throw new AccessError(`You don't have access to ${issueKey}.`);
  }
  if (!response.ok) {
    throw new Error(`Jira returned ${response.status} for ${issueKey}.`);
  }
  const issue = (await response.json()) as IssueResponse;
  const projectKey = issue.fields.project?.key;
  if (!projectKey) throw new Error(`${issueKey} has no project.`);
  return {
    key: issue.key,
    summary: issue.fields.summary ?? '',
    projectKey,
    components: (issue.fields.components ?? []).flatMap((c) => (c.name ? [c.name] : [])),
    labels: issue.fields.labels ?? [],
    url: `${new URL(issue.self).origin}/browse/${issue.key}`,
  };
}

export async function assertProjectAccess(projectKey: string): Promise<void> {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/project/${projectKey}`, { headers: { Accept: 'application/json' } });
  if (response.status === 404 || response.status === 403) {
    throw new AccessError(`You don't have access to project ${projectKey}.`);
  }
  if (!response.ok) {
    throw new Error(`Jira returned ${response.status} for project ${projectKey}.`);
  }
}
