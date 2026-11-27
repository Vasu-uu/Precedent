import { describe, expect, it } from 'vitest';
import { validateDecisionInput } from '../src/domain/validateDecisionInput';
import { sessionStorageDecision } from './support/fixtures';

describe('validateDecisionInput', () => {
  it('accepts a complete decision and trims text', () => {
    const result = validateDecisionInput({
      ...sessionStorageDecision(),
      title: '  Session storage moves from Redis to Postgres  ',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.title).toBe('Session storage moves from Redis to Postgres');
  });

  it('rejects a decision without a source', () => {
    const result = validateDecisionInput({ ...sessionStorageDecision(), sources: [] });
    expect(result).toEqual({ ok: false, errors: { sources: 'A decision needs at least one source.' } });
  });

  it('rejects a source link that is not https', () => {
    const decision = sessionStorageDecision();
    const result = validateDecisionInput({
      ...decision,
      sources: [{ ...decision.sources[0], url: 'javascript:alert(1)' }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.sources).toMatch(/https/);
  });

  it('rejects a Jira source whose ref is not an issue key', () => {
    const decision = sessionStorageDecision();
    const result = validateDecisionInput({
      ...decision,
      sources: [{ ...decision.sources[0], ref: 'sessions ticket' }],
    });
    expect(result.ok).toBe(false);
  });

  it('rejects impossible dates', () => {
    const result = validateDecisionInput({ ...sessionStorageDecision(), decidedOn: '2026-02-30' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.decidedOn).toBeDefined();
  });

  it('drops fully empty alternative rows but rejects unnamed ones with a reason', () => {
    const blankRow = validateDecisionInput({
      ...sessionStorageDecision(),
      alternatives: [{ option: '', whyNot: '' }],
    });
    expect(blankRow.ok && blankRow.value.alternatives).toEqual([]);

    const unnamed = validateDecisionInput({
      ...sessionStorageDecision(),
      alternatives: [{ option: '', whyNot: 'Too slow' }],
    });
    expect(unnamed.ok).toBe(false);
  });

  it('upper-cases and de-duplicates project keys', () => {
    const result = validateDecisionInput({
      ...sessionStorageDecision(),
      scope: { projectKeys: ['mer', 'MER'], components: [], labels: [] },
    });
    expect(result.ok && result.value.scope.projectKeys).toEqual(['MER']);
  });

  it('reports every missing field on an empty payload', () => {
    const result = validateDecisionInput(undefined);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(
        ['decidedOn', 'outcome', 'owner', 'rationale', 'scope', 'sources', 'title'].sort(),
      );
    }
  });

  it('rejects an over-long quote', () => {
    const decision = sessionStorageDecision();
    const result = validateDecisionInput({
      ...decision,
      sources: [{ ...decision.sources[0], quote: 'x'.repeat(301) }],
    });
    expect(result.ok).toBe(false);
  });
});
