import type { DecisionSource } from '../domain/decision';
import { validateDecisionInput, type ValidationResult } from '../domain/validateDecisionInput';
import type { DecisionFormValues } from '../shared/api';

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Combines untrusted form values with the project and source the server resolved itself. */
export function buildDecisionInput(
  raw: unknown,
  projectKey: string,
  source: Omit<DecisionSource, 'quote'> & { fallbackQuote?: string },
): ValidationResult {
  const values = (raw ?? {}) as Partial<Record<keyof DecisionFormValues, unknown>>;
  const typedQuote = typeof values.quote === 'string' ? values.quote.trim() : '';
  const quote = typedQuote || source.fallbackQuote?.trim() || '';
  const { fallbackQuote: _fallback, ...sourceFields } = source;
  return validateDecisionInput({
    ...values,
    scope: { projectKeys: [projectKey], components: stringList(values.components), labels: stringList(values.labels) },
    sources: [{ ...sourceFields, ...(quote ? { quote } : {}) }],
  });
}
