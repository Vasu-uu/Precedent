import type { Decision } from '../domain/decision';

export interface AgentDecision {
  key: string;
  title: string;
  status: Decision['status'];
  decidedOn: string;
  owner: string;
  outcome: string;
  rationale: string;
  supersededBy?: string;
  sources: Array<{ type: string; url: string; label: string; quote?: string }>;
  alternatives?: Decision['alternatives'];
  scope?: Decision['scope'];
}

function sourceLabel(source: Decision['sources'][number]): string {
  switch (source.type) {
    case 'jira-issue':
      return source.ref;
    case 'jira-comment':
      return `Comment on ${source.ref}`;
    case 'confluence-page':
      return 'Confluence page';
    case 'pull-request':
      return `Pull request ${source.ref}`;
    case 'manual':
      return source.ref;
  }
}

/**
 * The shape the agent reasons over. Kept flat and explicit: status, date, owner name and every
 * source link travel with each decision, so the agent can always cite them.
 */
export function formatForAgent(
  decision: Decision,
  names: Map<string, string>,
  detail: 'summary' | 'full',
): AgentDecision {
  return {
    key: decision.key,
    title: decision.title,
    status: decision.status,
    decidedOn: decision.decidedOn,
    owner: names.get(decision.owner) ?? decision.owner,
    outcome: decision.outcome,
    rationale: decision.rationale,
    ...(decision.supersededBy ? { supersededBy: decision.supersededBy } : {}),
    sources: decision.sources.map((source) => ({
      type: source.type,
      url: source.url,
      label: sourceLabel(source),
      ...(source.quote ? { quote: source.quote } : {}),
    })),
    ...(detail === 'full' ? { alternatives: decision.alternatives, scope: decision.scope } : {}),
  };
}
