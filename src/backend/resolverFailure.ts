import { CandidateError } from '../storage/candidateRepository';
import { DecisionError } from '../storage/decisionRepository';
import type { Failure } from '../shared/api';
import { AccessError } from './jiraAccess';

/**
 * Turns expected errors into messages the panel can show, and logs the rest.
 * Unexpected errors get a generic message so internal details don't reach the UI.
 */
export function toFailure(error: unknown, fallback: string): Failure {
  if (error instanceof AccessError || error instanceof DecisionError || error instanceof CandidateError) {
    return { ok: false, message: error.message };
  }
  console.error(fallback, error);
  return { ok: false, message: fallback };
}
