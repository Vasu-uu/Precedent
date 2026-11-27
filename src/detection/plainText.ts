const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/**
 * Jira comment body (REST v2 wiki markup) to plain text.
 * Quoted and code blocks are dropped: a quote repeats someone else's words, and code isn't prose.
 */
export function wikiMarkupToText(markup: string): string {
  return markup
    .replace(/\{code(?::[^}]*)?\}[\s\S]*?\{code\}/gi, ' ')
    .replace(/\{noformat\}[\s\S]*?\{noformat\}/gi, ' ')
    .replace(/\{quote\}[\s\S]*?\{quote\}/gi, ' ')
    .replace(/^bq\..*$/gim, ' ')
    .replace(/\[~accountid:[^\]]+\]/gi, 'someone')
    .replace(/\[([^|\]]+)\|[^\]]+\]/g, '$1')
    .replace(/\{color(?::[^}]*)?\}/gi, '')
    .replace(/^h[1-6]\.\s*/gim, '')
    .replace(/^[*#-]+\s+/gm, '')
    .replace(/(^|\s)[*_+-]([^*_+\-\n]+)[*_+-](?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Confluence storage format (XHTML) to plain text, without code macros or images. */
export function storageFormatToText(storage: string): string {
  const withoutMacros = storage
    .replace(/<ac:structured-macro[^>]*ac:name="(code|noformat)"[\s\S]*?<\/ac:structured-macro>/gi, ' ')
    .replace(/<ac:image[\s\S]*?<\/ac:image>/gi, ' ')
    .replace(/<ac:plain-text-body>[\s\S]*?<\/ac:plain-text-body>/gi, ' ');
  const withBreaks = withoutMacros.replace(/<\/(p|li|h[1-6]|tr|div|blockquote)>|<br\s*\/?>/gi, '\n');
  return decodeEntities(withBreaks.replace(/<[^>]+>/g, ' '))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}
