import { kvs } from '@forge/kvs';

export interface IssueHint {
  relatedDecisionKeys: string[];
  computedAt: number;
}

const hintKey = (issueKey: string) => `issue-hint:${issueKey}`;

export const readIssueHint = (issueKey: string) => kvs.get<IssueHint>(hintKey(issueKey));

export const writeIssueHint = (issueKey: string, relatedDecisionKeys: string[]) =>
  kvs.set<IssueHint>(hintKey(issueKey), { relatedDecisionKeys, computedAt: Date.now() });
