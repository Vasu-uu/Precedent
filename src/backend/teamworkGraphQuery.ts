/**
 * Curated Teamwork Graph query for work linked to a Jira issue. The curated fields come from the
 * Teamwork Graph docs; the field names inside the ExternalPullRequest and ExternalDeployment
 * fragments are not documented and must be checked in the schema explorer
 * (https://<site>.atlassian.net/gateway/api/graphql/twg) on the first deploy. If they are wrong the
 * query returns errors and related-work falls back to Jira links, saying so.
 */
export const ISSUE_RELATED_WORK_QUERY = `
query precedent_issueRelatedWork($id: ID!) {
  jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
    edges {
      node {
        __typename
        ... on ExternalPullRequest {
          displayName
          url
        }
      }
    }
  }
  jiraWorkItemLinkedExternalDeployments(id: $id, first: 25) {
    edges {
      node {
        __typename
        ... on ExternalDeployment {
          displayName
          url
          environmentType
        }
      }
    }
  }
}`;

export interface GraphNode {
  __typename?: string;
  displayName?: string;
  url?: string;
  environmentType?: string;
}

export interface IssueRelatedWorkResponse {
  data?: {
    jiraWorkItemLinkedExternalPullRequests?: { edges?: Array<{ node?: GraphNode }> };
    jiraWorkItemLinkedExternalDeployments?: { edges?: Array<{ node?: GraphNode }> };
  };
  errors?: Array<{ message?: string }>;
}

export function issueAri(cloudId: string, issueId: string): string {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}
