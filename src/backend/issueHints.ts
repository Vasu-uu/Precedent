import type { Decision } from '../domain/decision';
import { relatedDecisions } from '../ranking/relatedDecisions';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { readDecisionsChangedAt, readIssueHint, writeIssueHint } from '../storage/issueHints';
import { fetchIssueDetail, type IssueDetail } from './issueDetail';

async function computeHint(issue: IssueDetail): Promise<string[]> {
  const repository = forgeDecisionRepository();
  const [projectDecisions, linked] = await Promise.all([
    repository.listForProject(issue.projectKey, 'accepted'),
    repository.listForTarget(issue.key),
  ]);
  const related = relatedDecisions(projectDecisions, issue, Date.now(), linked.map((d) => d.key));
  const keys = related.map((r) => r.decision.key);
  await writeIssueHint(issue.key, keys);
  return keys;
}

interface IssueEvent {
  issue?: { key?: string };
}

/** Recomputes the stored hint when an issue is created or edited, so the panel can render from storage. */
export async function onIssueChanged(event: IssueEvent): Promise<void> {
  const issueKey = event.issue?.key;
  if (!issueKey) {
    console.warn('Issue event without an issue key', Object.keys(event));
    return;
  }
  try {
    const issue = await fetchIssueDetail('app', issueKey);
    if (issue) await computeHint(issue);
  } catch (error) {
    console.error(`Couldn't refresh related decisions for ${issueKey}`, error);
  }
}

/**
 * Related decisions for the issue panel. Uses the stored hint while it is newer than the project's
 * last decision change; otherwise recomputes it, so an issue created before a decision was logged
 * still finds it. Decisions that are no longer accepted, or are linked to the issue, are dropped.
 */
export async function relatedDecisionsForPanel(
  issueKey: string,
  projectKey: string,
  linkedKeys: string[],
): Promise<Decision[]> {
  const [hint, changedAt] = await Promise.all([readIssueHint(issueKey), readDecisionsChangedAt(projectKey)]);
  let keys = hint && hint.computedAt >= changedAt ? hint.relatedDecisionKeys : undefined;
  if (!keys) {
    const issue = await fetchIssueDetail('user', issueKey);
    keys = issue ? await computeHint(issue) : [];
  }
  const linked = new Set(linkedKeys);
  const decisions = await forgeDecisionRepository().getMany(keys.filter((key) => !linked.has(key)));
  return decisions.filter((d) => d.status === 'accepted');
}
