import type { Highlight } from '../detection/detectCandidate';

export const CANDIDATE_STATUSES = ['open', 'dismissed', 'confirmed'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export type CandidateSourceType = 'jira-comment' | 'confluence-page';

/** A passage that looks like a decision, waiting for a person to confirm or dismiss it. */
export interface Candidate {
  /** `jira-comment:<commentId>` or `confluence-page:<pageId>`, so an edit updates the same candidate. */
  id: string;
  sourceType: CandidateSourceType;
  /** Issue key for comments, page id for pages. */
  sourceRef: string;
  sourceTitle: string;
  url: string;
  excerpt: string;
  highlights: Highlight[];
  detectedPhrases: string[];
  score: number;
  projectKey: string;
  authorAccountId: string;
  status: CandidateStatus;
  detectedAt: number;
  reviewedBy?: string;
  reviewedAt?: number;
  decisionKey?: string;
}

export function candidateId(sourceType: CandidateSourceType, sourceId: string): string {
  return `${sourceType}:${sourceId}`;
}
