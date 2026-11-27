import type { Decision, DecisionInput, DecisionStatus } from '../domain/decision';
import type { FieldErrors } from '../domain/validateDecisionInput';

/** What a resolver returns when a request can't be carried out. `message` is shown to the user. */
export type Failure = { ok: false; message: string; fieldErrors?: FieldErrors };
export type Outcome<T> = ({ ok: true } & T) | Failure;

export interface IssueSummary {
  key: string;
  summary: string;
  projectKey: string;
  components: string[];
  labels: string[];
  url: string;
}

export interface IssuePanelData {
  issue: IssueSummary;
  decisions: Decision[];
  accountId: string;
}

/** The issue itself is always added as a source on the server, so the form can't drop it. */
export type LogDecisionPayload = Omit<DecisionInput, 'sources'> & { quote: string };

export type IssuePanelApi = {
  getIssuePanel: () => Outcome<{ data: IssuePanelData }>;
  logDecision: (payload: LogDecisionPayload) => Outcome<{ decision: Decision }>;
};

export interface ListDecisionsPayload {
  query: string;
  status?: DecisionStatus;
}

export type ProjectPageApi = {
  listDecisions: (payload: ListDecisionsPayload) => Outcome<{ decisions: Decision[]; truncated: boolean }>;
  listReplacementOptions: (payload: { key: string }) => Outcome<{ decisions: Decision[] }>;
  supersedeDecision: (payload: { key: string; replacementKey: string }) => Outcome<{ decision: Decision }>;
  reverseDecision: (payload: { key: string }) => Outcome<{ decision: Decision }>;
};
