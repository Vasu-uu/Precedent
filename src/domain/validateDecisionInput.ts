import {
  type DecisionInput,
  type DecisionSource,
  ISSUE_KEY_PATTERN,
  PROJECT_KEY_PATTERN,
  SOURCE_TYPES,
} from './decision';

export const LIMITS = {
  title: 120,
  outcome: 300,
  rationale: 2000,
  alternatives: 10,
  option: 200,
  whyNot: 500,
  quote: 300,
  sources: 20,
  scopeItems: 20,
} as const;

export type FieldErrors = Partial<Record<keyof DecisionInput, string>>;

export type ValidationResult =
  | { ok: true; value: DecisionInput }
  | { ok: false; errors: FieldErrors };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const items = value.map(asString).filter((item) => item.length > 0);
  return [...new Set(items)];
}

function lengthError(label: string, value: string, max: number): string | undefined {
  if (value.length === 0) return `Add a ${label}.`;
  if (value.length > max) return `Keep the ${label} under ${max} characters.`;
  return undefined;
}

function sourceError(source: DecisionSource): string | undefined {
  if (!(SOURCE_TYPES as readonly string[]).includes(source.type)) {
    return 'One of the sources has an unknown type.';
  }
  if (!/^https:\/\/\S+$/.test(source.url)) {
    return 'Every source needs a link that starts with https://.';
  }
  if (source.ref.length === 0) return 'Every source needs a reference.';
  if ((source.type === 'jira-issue' || source.type === 'jira-comment') && !ISSUE_KEY_PATTERN.test(source.ref)) {
    return `"${source.ref}" is not a Jira issue key.`;
  }
  if (source.quote !== undefined && source.quote.length > LIMITS.quote) {
    return `Keep quotes under ${LIMITS.quote} characters.`;
  }
  return undefined;
}

/** Validates untrusted input from a resolver payload and returns a normalized copy. */
export function validateDecisionInput(raw: unknown): ValidationResult {
  const input = (raw ?? {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const title = asString(input.title);
  const outcome = asString(input.outcome);
  const rationale = asString(input.rationale);
  const decidedOn = asString(input.decidedOn);
  const owner = asString(input.owner);

  const titleError = lengthError('title', title, LIMITS.title);
  if (titleError) errors.title = titleError;
  const outcomeError = lengthError('outcome', outcome, LIMITS.outcome);
  if (outcomeError) errors.outcome = outcomeError;
  const rationaleError = lengthError('rationale', rationale, LIMITS.rationale);
  if (rationaleError) errors.rationale = rationaleError;

  if (!isRealDate(decidedOn)) errors.decidedOn = 'Pick the date the decision was made.';
  if (owner.length === 0) errors.owner = 'Pick an owner for this decision.';

  const rawAlternatives = Array.isArray(input.alternatives) ? input.alternatives : [];
  const alternatives = rawAlternatives
    .map((item) => {
      const alt = (item ?? {}) as Record<string, unknown>;
      return { option: asString(alt.option), whyNot: asString(alt.whyNot) };
    })
    .filter((alt) => alt.option.length > 0 || alt.whyNot.length > 0);
  if (alternatives.length > LIMITS.alternatives) {
    errors.alternatives = `List at most ${LIMITS.alternatives} alternatives.`;
  } else if (alternatives.some((alt) => alt.option.length === 0)) {
    errors.alternatives = 'Name each alternative, or remove the empty one.';
  } else if (alternatives.some((alt) => alt.option.length > LIMITS.option || alt.whyNot.length > LIMITS.whyNot)) {
    errors.alternatives = `Keep each alternative under ${LIMITS.option} characters and its reason under ${LIMITS.whyNot}.`;
  }

  const rawScope = (input.scope ?? {}) as Record<string, unknown>;
  const scope = {
    projectKeys: [...new Set(asStringList(rawScope.projectKeys).map((key) => key.toUpperCase()))],
    components: asStringList(rawScope.components),
    labels: asStringList(rawScope.labels),
  };
  if (scope.projectKeys.length === 0) {
    errors.scope = 'A decision needs at least one project.';
  } else if (scope.projectKeys.some((key) => !PROJECT_KEY_PATTERN.test(key))) {
    errors.scope = 'One of the project keys is not valid.';
  } else if (
    scope.projectKeys.length > LIMITS.scopeItems ||
    scope.components.length > LIMITS.scopeItems ||
    scope.labels.length > LIMITS.scopeItems
  ) {
    errors.scope = `Limit the scope to ${LIMITS.scopeItems} projects, components and labels each.`;
  }

  const rawSources = Array.isArray(input.sources) ? input.sources : [];
  const sources: DecisionSource[] = rawSources.map((item) => {
    const src = (item ?? {}) as Record<string, unknown>;
    const quote = asString(src.quote);
    return {
      type: asString(src.type) as DecisionSource['type'],
      url: asString(src.url),
      ref: asString(src.ref),
      ...(quote.length > 0 ? { quote } : {}),
    };
  });
  if (sources.length === 0) {
    errors.sources = 'A decision needs at least one source.';
  } else if (sources.length > LIMITS.sources) {
    errors.sources = `Link at most ${LIMITS.sources} sources.`;
  } else {
    const firstError = sources.map(sourceError).find((message) => message !== undefined);
    if (firstError) errors.sources = firstError;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { title, outcome, rationale, alternatives, decidedOn, owner, scope, sources },
  };
}
