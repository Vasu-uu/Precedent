import { describe, expect, it } from 'vitest';
import { detectCandidate } from '../src/detection/detectCandidate';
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
