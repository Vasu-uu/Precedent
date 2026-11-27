import { kvs } from '@forge/kvs';

export interface IssueHint {
  relatedDecisionKeys: string[];
  computedAt: number;
}

const hintKey = (issueKey: string) => `issue-hint:${issueKey}`;

export const readIssueHint = (issueKey: string) => kvs.get<IssueHint>(hintKey(issueKey));

export const writeIssueHint = (issueKey: string, relatedDecisionKeys: string[]) =>
  kvs.set<IssueHint>(hintKey(issueKey), { relatedDecisionKeys, computedAt: Date.now() });

const changedAtKey = (projectKey: string) => `decisions-changed-at:${projectKey}`;

/** When any decision in the project was last created or changed status. */
export const readDecisionsChangedAt = async (projectKey: string) => (await kvs.get<number>(changedAtKey(projectKey))) ?? 0;

export const markDecisionsChanged = (projectKey: string) => kvs.set(changedAtKey(projectKey), Date.now());
