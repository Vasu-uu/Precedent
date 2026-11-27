import { describe, expect, it } from 'vitest';
import { storageFormatToText, wikiMarkupToText } from '../src/detection/plainText';

describe('wikiMarkupToText', () => {
  it('drops quoted text so someone else\'s words are not attributed to the commenter', () => {
    const markup = '{quote}We decided to use Redis.{quote}\nThat was before the eviction incident.';
    expect(wikiMarkupToText(markup)).toBe('That was before the eviction incident.');
  });

  it('drops code blocks and keeps link text', () => {
    const markup = 'See [the ADR|https://x.atlassian.net/wiki/x] for details.\n{code:sql}SELECT 1;{code}';
    expect(wikiMarkupToText(markup)).toBe('See the ADR for details.');
  });

  it('replaces mentions and strips simple formatting', () => {
    expect(wikiMarkupToText('[~accountid:5b10a284] *we decided* to ship')).toBe('someone we decided to ship');
  });
});

describe('storageFormatToText', () => {
  it('keeps block structure as lines and decodes entities', () => {
    const storage =
      '<h2>Decision</h2><p>We&rsquo;ll go with cursors&nbsp;because offsets drift.</p><ul><li>Owner: Priya</li></ul>';
    expect(storageFormatToText(storage)).toBe(
      'Decision\nWe’ll go with cursors because offsets drift.\nOwner: Priya',
    );
  });

  it('drops code macros', () => {
    const storage =
      '<p>Context</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[decided to]]></ac:plain-text-body></ac:structured-macro>';
    expect(storageFormatToText(storage)).toBe('Context');
  });
});
