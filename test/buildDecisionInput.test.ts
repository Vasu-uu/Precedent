import { describe, expect, it } from 'vitest';
import { buildDecisionInput } from '../src/backend/buildDecisionInput';

const form = {
  title: 'Cursor-based pagination for the public API',
  outcome: 'List endpoints use opaque cursors.',
  rationale: 'Offsets skip rows during concurrent inserts.',
  alternatives: [],
  decidedOn: '2026-05-02',
  owner: '5b10ac8d82e05b22cc7d4ef5',
  components: ['public-api'],
  labels: ['pagination'],
  quote: '',
};

const source = {
  type: 'jira-comment' as const,
  url: 'https://meridian-demo.atlassian.net/browse/MER-12?focusedCommentId=10400',
  ref: 'MER-12',
};

describe('buildDecisionInput', () => {
  it('uses the server-side project and source, ignoring any sent by the form', () => {
    const result = buildDecisionInput(
      {
        ...form,
        scope: { projectKeys: ['SECRET'] },
        sources: [{ type: 'manual', url: 'https://evil.example', ref: 'x' }],
      },
      'MER',
      source,
    );
    expect(result.ok && result.value.scope.projectKeys).toEqual(['MER']);
    expect(result.ok && result.value.sources).toEqual([source]);
  });

  it('falls back to the detected excerpt when the quote is left empty', () => {
    const result = buildDecisionInput(form, 'MER', { ...source, fallbackQuote: "Let's go with cursors." });
    expect(result.ok && result.value.sources[0]?.quote).toBe("Let's go with cursors.");
  });

  it('prefers the quote the reviewer typed', () => {
    const result = buildDecisionInput({ ...form, quote: 'Cursors it is.' }, 'MER', {
      ...source,
      fallbackQuote: 'ignored',
    });
    expect(result.ok && result.value.sources[0]?.quote).toBe('Cursors it is.');
  });

  it('drops non-string components and labels', () => {
    const result = buildDecisionInput({ ...form, components: ['api', 7, null], labels: 'x' }, 'MER', source);
    expect(result.ok && result.value.scope).toEqual({ projectKeys: ['MER'], components: ['api'], labels: [] });
  });
});
