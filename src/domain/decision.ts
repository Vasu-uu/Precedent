export const DECISION_STATUSES = ['accepted', 'superseded', 'reversed'] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const SOURCE_TYPES = [
  'jira-comment',
  'jira-issue',
  'confluence-page',
  'pull-request',
  'manual',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export interface Alternative {
  option: string;
  whyNot: string;
}

export interface DecisionSource {
  type: SourceType;
  url: string;
  /** Issue key for Jira sources, page id for Confluence, free text otherwise. */
  ref: string;
  quote?: string;
}

export interface DecisionScope {
  projectKeys: string[];
  components: string[];
  labels: string[];
}

/** What a person fills in when logging or confirming a decision. */
export interface DecisionInput {
  title: string;
  outcome: string;
  rationale: string;
  alternatives: Alternative[];
  decidedOn: string;
  owner: string;
  scope: DecisionScope;
  sources: DecisionSource[];
}

export interface Decision extends DecisionInput {
  key: string;
  status: DecisionStatus;
  confirmedBy: string;
  supersededBy?: string;
  createdFrom: 'manual' | 'candidate';
  createdAt: number;
  updatedAt: number;
  statusChangedAt?: number;
  statusChangedBy?: string;
}

export const DECISION_KEY_PATTERN = /^DEC-[1-9][0-9]*$/;
export const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-[1-9][0-9]*$/;
export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]+$/;

export function decisionKey(sequence: number): string {
  return `DEC-${sequence}`;
}
