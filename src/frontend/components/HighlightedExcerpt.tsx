import React from 'react';
import { Strong, Text } from '@forge/react';
import type { Highlight } from '../../detection/detectCandidate';

/** Shows the excerpt with the phrases that triggered detection in bold, so reviewers see why it was flagged. */
export function HighlightedExcerpt({ excerpt, highlights }: { excerpt: string; highlights: Highlight[] }) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const { start, end } of highlights) {
    if (start < cursor || end > excerpt.length) continue;
    if (start > cursor) parts.push(excerpt.slice(cursor, start));
    parts.push(<Strong key={start}>{excerpt.slice(start, end)}</Strong>);
    cursor = end;
  }
  if (cursor < excerpt.length) parts.push(excerpt.slice(cursor));
  return <Text>"{parts}"</Text>;
}
