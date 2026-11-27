const STOPWORDS = new Set(
  (
    'a an and are as at be but by did do does for from had has have how i if in into is it its ' +
    'of on or our so that the their them then there these they this to was we were what when ' +
    'where which who why will with would you your us should can could about after before over ' +
    'than too very just also not no yes'
  ).split(' '),
);

/** Strips common English suffixes so "sessions" matches "session" and "paginated" matches "paginate". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && /(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(stem);
}
