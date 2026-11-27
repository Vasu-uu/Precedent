import type { Candidate } from '../domain/candidate';
import type { Decision } from '../domain/decision';

/**
 * Entity and index names must match `app.storage.entities` in manifest.yml.
 * Entities can't be deleted once deployed, so change these with care.
 */
export const DECISION_ENTITY = 'decision';
export const DECISION_LINK_ENTITY = 'decision-link';

export const DECISION_INDEXES = {
  byProject: { name: 'by-project', partition: ['projectKey'], range: 'updatedAt' },
  byProjectStatus: { name: 'by-project-status', partition: ['projectKey', 'status'], range: 'updatedAt' },
  byUpdated: { name: 'by-updated', partition: [], range: 'updatedAt' },
} as const;

export const DECISION_LINK_INDEXES = {
  byTarget: { name: 'by-target', partition: ['targetRef'], range: 'decisionKey' },
} as const;

/** A decision as stored. `projectKey` is the primary project, used for indexing. */
export type StoredDecision = Omit<Decision, 'key'> & { projectKey: string };

/** Joins a decision to something it was decided on, such as a Jira issue. */
export interface DecisionLink {
  targetRef: string;
  decisionKey: string;
}

export const DECISION_SEQUENCE_KEY = 'decision-sequence';

export const CANDIDATE_ENTITY = 'candidate';

export const CANDIDATE_INDEXES = {
  byProjectStatus: { name: 'by-project-status', partition: ['projectKey', 'status'], range: 'score' },
  bySourceStatus: { name: 'by-source-status', partition: ['sourceRef', 'status'], range: 'detectedAt' },
} as const;

export type StoredCandidate = Omit<Candidate, 'id'>;
