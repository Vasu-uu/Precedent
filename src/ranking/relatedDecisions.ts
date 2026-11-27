import type { Decision } from '../domain/decision';
import { type RankedDecision, rankDecisions } from './rankDecisions';

export interface IssueText {
  summary: string;
  description: string;
  projectKey: string;
  components: string[];
  labels: string[];
}

export const MAX_RELATED = 5;
/** A decision must share this many distinct words with the issue... */
export const MIN_SHARED_TERMS = 3;
/** ...or this many plus a component or label, to count as related. */
export const MIN_SHARED_TERMS_WITH_SCOPE = 2;

function sharesScope(decision: Decision, issue: IssueText): boolean {
  const lower = (items: string[]) => new Set(items.map((item) => item.toLowerCase()));
  const components = lower(issue.components);
  const labels = lower(issue.labels);
  return (
    decision.scope.components.some((c) => components.has(c.toLowerCase())) ||
    decision.scope.labels.some((l) => labels.has(l.toLowerCase()))
  );
}

/**
 * Accepted decisions that look related to an issue's text. "Related" is deliberately weak:
 * it means "worth a look", never "conflicts". Judging conflict is left to a person or the agent.
 */
export function relatedDecisions(
  decisions: Decision[],
  issue: IssueText,
  now: number,
  excludeKeys: string[] = [],
): RankedDecision[] {
  const excluded = new Set(excludeKeys);
  const candidates = decisions.filter((d) => d.status === 'accepted' && !excluded.has(d.key));
  return rankDecisions(candidates, {
    text: `${issue.summary} ${issue.summary} ${issue.description}`,
    projectKey: issue.projectKey,
    components: issue.components,
    labels: issue.labels,
    now,
  })
    .filter(
      (ranked) =>
        ranked.matchedTerms >= MIN_SHARED_TERMS ||
        (ranked.matchedTerms >= MIN_SHARED_TERMS_WITH_SCOPE && sharesScope(ranked.decision, issue)),
    )
    .slice(0, MAX_RELATED);
}
