import api, { route } from '@forge/api';
import { wikiMarkupToText } from '../detection/plainText';
import { AccessError } from './jiraAccess';

export interface IssueLinkSummary {
  key: string;
  summary: string;
  relation: string;
  url: string;
}

export interface IssueDetail {
  id: string;
  key: string;
  summary: string;
  description: string;
  projectKey: string;
  components: string[];
  labels: string[];
  url: string;
  siteOrigin: string;
  assigneeAccountId?: string;
  reporterAccountId?: string;
  links: IssueLinkSummary[];
}

interface IssueResponse {
  id: string;
  key: string;
  self: string;
  fields: {
    summary?: string;
    description?: string | null;
    project?: { key?: string };
    components?: Array<{ name?: string }>;
    labels?: string[];
    assignee?: { accountId?: string } | null;
    reporter?: { accountId?: string } | null;
    issuelinks?: Array<{
      type?: { inward?: string; outward?: string };
      inwardIssue?: { key?: string; fields?: { summary?: string } };
      outwardIssue?: { key?: string; fields?: { summary?: string } };
    }>;
  };
}

const FIELDS = 'summary,description,project,components,labels,assignee,reporter,issuelinks';

/**
 * Reads an issue with its description as plain text. REST v2 returns the description as wiki
 * markup, which reuses the comment text conversion instead of walking ADF.
 */
export async function fetchIssueDetail(as: 'user' | 'app', issueKey: string): Promise<IssueDetail | undefined> {
  const requester = as === 'user' ? api.asUser() : api.asApp();
  const response = await requester.requestJira(route`/rest/api/2/issue/${issueKey}?fields=${FIELDS}`, {
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) return undefined;
  if (response.status === 403) throw new AccessError(`You don't have access to ${issueKey}.`);
  if (!response.ok) throw new Error(`Jira returned ${response.status} for ${issueKey}.`);

  const issue = (await response.json()) as IssueResponse;
  const projectKey = issue.fields.project?.key;
  if (!projectKey) return undefined;
  const siteOrigin = new URL(issue.self).origin;

  const links = (issue.fields.issuelinks ?? []).flatMap((link) => {
    const other = link.outwardIssue ?? link.inwardIssue;
    const relation = link.outwardIssue ? link.type?.outward : link.type?.inward;
    if (!other?.key) return [];
    return [
      {
        key: other.key,
        summary: other.fields?.summary ?? '',
        relation: relation ?? 'relates to',
        url: `${siteOrigin}/browse/${other.key}`,
      },
    ];
  });

  return {
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary ?? '',
    description: wikiMarkupToText(issue.fields.description ?? ''),
    projectKey,
    components: (issue.fields.components ?? []).flatMap((c) => (c.name ? [c.name] : [])),
    labels: issue.fields.labels ?? [],
    url: `${siteOrigin}/browse/${issue.key}`,
    siteOrigin,
    ...(issue.fields.assignee?.accountId ? { assigneeAccountId: issue.fields.assignee.accountId } : {}),
    ...(issue.fields.reporter?.accountId ? { reporterAccountId: issue.fields.reporter.accountId } : {}),
    links,
  };
}
