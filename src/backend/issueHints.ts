import type { Decision } from '../domain/decision';
import { relatedDecisions } from '../ranking/relatedDecisions';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { readIssueHint, writeIssueHint } from '../storage/issueHints';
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
 * Related decisions for the issue panel. Uses the stored hint when there is one, and computes it
 * for issues that haven't changed since Precedent was installed. Decisions that were superseded,
 * reversed or linked since the hint was stored are dropped.
 */
export async function relatedDecisionsForPanel(issueKey: string, linkedKeys: string[]): Promise<Decision[]> {
  const hint = await readIssueHint(issueKey);
  let keys = hint?.relatedDecisionKeys;
  if (!keys) {
    const issue = await fetchIssueDetail('user', issueKey);
    keys = issue ? await computeHint(issue) : [];
  }
  const linked = new Set(linkedKeys);
  const decisions = await forgeDecisionRepository().getMany(keys.filter((key) => !linked.has(key)));
  return decisions.filter((d) => d.status === 'accepted');
}
