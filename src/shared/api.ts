import type { Candidate } from '../domain/candidate';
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

/**
 * What the decision form sends. The server sets the project scope and the sources,
 * so a form can't log a decision against a project or source the user didn't open.
 */
export type DecisionFormValues = Omit<DecisionInput, 'sources' | 'scope'> & {
  components: string[];
  labels: string[];
  quote: string;
};

export interface ConfirmationDraft {
  candidate: Candidate;
  values: Pick<DecisionFormValues, 'title' | 'outcome' | 'rationale' | 'components' | 'labels' | 'quote'>;
  componentOptions: string[];
  labelOptions: string[];
}

type CandidateRef = { candidateId: string };

export type CandidateReviewApi = {
  prepareConfirmation: (payload: CandidateRef) => Outcome<{ draft: ConfirmationDraft }>;
  confirmCandidate: (payload: CandidateRef & { values: DecisionFormValues }) => Outcome<{ decision: Decision }>;
  dismissCandidate: (payload: CandidateRef) => Outcome<{ candidate: Candidate }>;
  restoreCandidate: (payload: CandidateRef) => Outcome<{ candidate: Candidate }>;
};

export interface IssuePanelData {
  issue: IssueSummary;
  decisions: Decision[];
  /** Accepted decisions whose wording overlaps the issue. Never presented as conflicts. */
  related: Decision[];
  candidates: Candidate[];
  accountId: string;
}

export type IssuePanelApi = CandidateReviewApi & {
  getIssuePanel: () => Outcome<{ data: IssuePanelData }>;
  logDecision: (payload: DecisionFormValues) => Outcome<{ decision: Decision }>;
};

export interface ListDecisionsPayload {
  query: string;
  status?: DecisionStatus;
}

export type ProjectPageApi = CandidateReviewApi & {
  listDecisions: (payload: ListDecisionsPayload) => Outcome<{ decisions: Decision[]; truncated: boolean }>;
  listCandidates: () => Outcome<{ candidates: Candidate[] }>;
  listReplacementOptions: (payload: { key: string }) => Outcome<{ decisions: Decision[] }>;
  supersedeDecision: (payload: { key: string; replacementKey: string }) => Outcome<{ decision: Decision }>;
  reverseDecision: (payload: { key: string }) => Outcome<{ decision: Decision }>;
};

export interface BylineData {
  page: { id: string; title: string; url: string; spaceKey: string };
  decisions: Decision[];
  /** The Jira project decisions from this page are filed under, when the space key matches one. */
  projectKey?: string;
  accountId: string;
}

export type BylineApi = {
  getByline: () => Outcome<{ data: BylineData }>;
  logDecisionFromPage: (payload: DecisionFormValues) => Outcome<{ decision: Decision }>;
};
