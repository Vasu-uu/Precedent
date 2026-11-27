import { describe, expect, it } from 'vitest';
import type { Decision } from '../src/domain/decision';
import { detectCandidate } from '../src/detection/detectCandidate';
import { draftFromExcerpt } from '../src/detection/draftFromExcerpt';
import { relatedDecisions } from '../src/ranking/relatedDecisions';
import { storageFormatToText, wikiMarkupToText } from '../src/detection/plainText';
import { COMPONENTS, ISSUES, PAGES } from '../scripts/seedData';

const comments = ISSUES.flatMap((issue) => issue.comments.map((comment) => ({ issue: issue.id, ...comment })));

describe('seed content', () => {
  it('has stable, unique ids and valid references', () => {
    const issueIds = new Set(ISSUES.map((i) => i.id));
    const pageIds = new Set(PAGES.map((p) => p.id));
    expect(issueIds.size).toBe(ISSUES.length);
    expect(pageIds.size).toBe(PAGES.length);
    for (const issue of ISSUES) {
      for (const ref of issue.relatesTo ?? []) expect(issueIds).toContain(ref);
      for (const ref of issue.pages ?? []) expect(pageIds).toContain(ref);
      for (const component of issue.components) expect(COMPONENTS).toContain(component);
    }
  });

  it('includes enough genuine decisions and decoys for the demo', () => {
    expect(comments.filter((c) => c.expect === 'decision').length).toBeGreaterThanOrEqual(8);
    expect(comments.filter((c) => c.expect === 'decoy').length).toBeGreaterThanOrEqual(5);
  });

  // The seed user is the reporter of every issue, so decoys are checked with the owner bonus applied.
  it.each(comments.filter((c) => c.expect !== 'decision'))('does not flag $issue: $body', ({ body }) => {
    expect(detectCandidate(wikiMarkupToText(body), { authorIsOwner: true })).toBeUndefined();
  });

  it.each(comments.filter((c) => c.expect === 'decision'))('flags $issue: $body', ({ body }) => {
    expect(detectCandidate(wikiMarkupToText(body), { authorIsOwner: false })).toBeDefined();
  });

  it.each(PAGES)('handles page $title as expected', (page) => {
    const detection = detectCandidate(storageFormatToText(page.body), { authorIsOwner: true });
    if (page.expect === 'decision') expect(detection).toBeDefined();
    else expect(detection).toBeUndefined();
  });

  it('flags the decision in the meeting notes, not the meeting logistics', () => {
    const notes = PAGES.find((p) => p.id === 'api-review-notes')!;
    const detection = detectCandidate(storageFormatToText(notes.body), { authorIsOwner: true })!;
    expect(detection.excerpt).toMatch(/^Decision: API v1 is switched off/);
  });
});

describe('seed demo moments', () => {
  const NOW = Date.parse('2026-12-01T00:00:00Z');

  /** A decision as a reviewer would confirm it, using the form's prefilled values unchanged. */
  function confirmed(issueId: string, key: string, status: Decision['status'] = 'accepted'): Decision {
    const issue = ISSUES.find((i) => i.id === issueId)!;
    const comment = issue.comments.find((c) => c.expect === 'decision')!;
    const detection = detectCandidate(wikiMarkupToText(comment.body), { authorIsOwner: true })!;
    const draft = draftFromExcerpt(detection.excerpt, issue.summary);
    return {
      ...draft,
      key,
      alternatives: [],
      decidedOn: '2026-06-01',
      owner: 'seed-user',
      scope: { projectKeys: ['MER'], components: issue.components, labels: issue.labels },
      sources: [{ type: 'jira-comment', url: `https://example.atlassian.net/browse/MER-1`, ref: 'MER-1' }],
      status,
      confirmedBy: 'seed-user',
      createdFrom: 'candidate',
      createdAt: 0,
      updatedAt: 0,
    };
  }

  const issueText = (id: string) => {
    const issue = ISSUES.find((i) => i.id === id)!;
    return { summary: issue.summary, description: issue.description, projectKey: 'MER', components: issue.components, labels: issue.labels };
  };

  const log = [
    confirmed('s01', 'DEC-1'),
    confirmed('s04', 'DEC-2', 'superseded'),
    confirmed('s05', 'DEC-3'),
    confirmed('s07', 'DEC-4'),
    confirmed('s09', 'DEC-5'),
    confirmed('s10', 'DEC-6'),
    confirmed('s11', 'DEC-7'),
    confirmed('s12', 'DEC-8'),
    confirmed('s13', 'DEC-9'),
  ];

  it('surfaces the sessions decision on the issue that moves sessions back to Redis', () => {
    expect(relatedDecisions(log, issueText('s03'), NOW)[0]?.decision.key).toBe('DEC-1');
  });

  it('surfaces the cursor decision, not the superseded offset one, on the page-number pagination issue', () => {
    const keys = relatedDecisions(log, issueText('s30'), NOW).map((r) => r.decision.key);
    expect(keys[0]).toBe('DEC-3');
    expect(keys).not.toContain('DEC-2');
  });

  it('links a calendar sync bug to the holds decision, which shares its component and wording', () => {
    expect(relatedDecisions(log, issueText('s16'), NOW).map((r) => r.decision.key)).toEqual(['DEC-8']);
  });

  it('shows nothing related on an unrelated issue', () => {
    expect(relatedDecisions(log, issueText('s26'), NOW)).toEqual([]);
    expect(relatedDecisions(log, issueText('s21'), NOW)).toEqual([]);
  });
});
