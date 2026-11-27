import api, { route } from '@forge/api';
import type { IssueDetail } from './issueDetail';
import {
  ISSUE_RELATED_WORK_QUERY,
  issueAri,
  type GraphNode,
  type IssueRelatedWorkResponse,
} from './teamworkGraphQuery';

export type RelatedSource = 'teamwork-graph' | 'jira-links';

export interface RelatedItem {
  kind: 'pull-request' | 'deployment' | 'confluence-page' | 'web-link' | 'issue' | 'person';
  title: string;
  url?: string;
  detail?: string;
  source: RelatedSource;
}

export interface RelatedWork {
  /** `teamwork-graph` when the graph returned anything; otherwise everything came from Jira links. */
  source: RelatedSource;
  items: RelatedItem[];
  notes: string[];
}

export const GRAPH_FALLBACK_NOTE =
  "Couldn't load related work from the Teamwork Graph. Showing Jira issue links and remote links instead.";
export const GRAPH_EMPTY_NOTE =
  'The Teamwork Graph returned no pull requests or deployments for this issue. That can also mean a scope is missing, so Jira links are shown as well.';

function graphItems(nodes: Array<{ node?: GraphNode }> | undefined, kind: RelatedItem['kind']): RelatedItem[] {
  return (nodes ?? []).flatMap(({ node }) => {
    if (!node) return [];
    return [
      {
        kind,
        title: node.displayName ?? node.__typename ?? kind,
        ...(node.url ? { url: node.url } : {}),
        ...(node.environmentType ? { detail: node.environmentType } : {}),
        source: 'teamwork-graph' as const,
      },
    ];
  });
}

/** Pull requests and deployments from the Teamwork Graph. Undefined when the call fails. */
async function readGraph(cloudId: string, issueId: string): Promise<RelatedItem[] | undefined> {
  try {
    const response = await api.asUser().requestTeamworkGraph(ISSUE_RELATED_WORK_QUERY, { id: issueAri(cloudId, issueId) });
    if (!response.ok) {
      console.warn(`Teamwork Graph returned ${response.status}`);
      return undefined;
    }
    const body = (await response.json()) as IssueRelatedWorkResponse;
    if (body.errors?.length) {
      console.warn('Teamwork Graph query errors', body.errors.map((e) => e.message));
      return undefined;
    }
    return [
      ...graphItems(body.data?.jiraWorkItemLinkedExternalPullRequests?.edges, 'pull-request'),
      ...graphItems(body.data?.jiraWorkItemLinkedExternalDeployments?.edges, 'deployment'),
    ];
  } catch (error) {
    console.warn('Teamwork Graph call failed', error);
    return undefined;
  }
}

interface RemoteLink {
  object?: { url?: string; title?: string };
  application?: { type?: string; name?: string };
}

/** Remote links, which is where Jira keeps links to Confluence pages and other web pages. */
async function readRemoteLinks(issueKey: string): Promise<RelatedItem[]> {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    console.warn(`Remote links returned ${response.status} for ${issueKey}`);
    return [];
  }
  const links = (await response.json()) as RemoteLink[];
  return links.flatMap((link) => {
    const url = link.object?.url;
    if (!url) return [];
    const isConfluence = link.application?.type === 'com.atlassian.confluence' || url.includes('/wiki/');
    return [
      {
        kind: isConfluence ? ('confluence-page' as const) : ('web-link' as const),
        title: link.object?.title ?? url,
        url,
        source: 'jira-links' as const,
      },
    ];
  });
}

function peopleItems(issue: IssueDetail, names: Map<string, string>): RelatedItem[] {
  const people: Array<[string | undefined, string]> = [
    [issue.assigneeAccountId, 'Assignee'],
    [issue.reporterAccountId, 'Reporter'],
  ];
  return people.flatMap(([accountId, role]) =>
    accountId ? [{ kind: 'person' as const, title: names.get(accountId) ?? accountId, detail: role, source: 'jira-links' as const }] : [],
  );
}

/**
 * Work linked to an issue. Pull requests and deployments come from the Teamwork Graph when it
 * answers. Confluence pages, linked issues and people always come from Jira, because the curated
 * graph queries don't cover them. An empty graph result never counts as "nothing exists".
 */
export async function relatedWorkForIssue(
  issue: IssueDetail,
  cloudId: string | undefined,
  names: Map<string, string>,
): Promise<RelatedWork> {
  const notes: string[] = [];
  const graph = cloudId ? await readGraph(cloudId, issue.id) : undefined;
  if (graph === undefined) notes.push(GRAPH_FALLBACK_NOTE);
  else if (graph.length === 0) notes.push(GRAPH_EMPTY_NOTE);

  const linkedIssues: RelatedItem[] = issue.links.map((link) => ({
    kind: 'issue',
    title: `${link.key}: ${link.summary}`,
    url: link.url,
    detail: link.relation,
    source: 'jira-links',
  }));

  const items = [...(graph ?? []), ...(await readRemoteLinks(issue.key)), ...linkedIssues, ...peopleItems(issue, names)];
  return { source: graph && graph.length > 0 ? 'teamwork-graph' : 'jira-links', items, notes };
}
