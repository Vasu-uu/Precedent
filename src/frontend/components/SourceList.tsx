import React from 'react';
import { Em, Link, Stack, Text } from '@forge/react';
import type { DecisionSource } from '../../domain/decision';

function sourceLabel(source: DecisionSource): string {
  switch (source.type) {
    case 'jira-issue':
      return source.ref;
    case 'jira-comment':
      return `Comment on ${source.ref}`;
    case 'confluence-page':
      return 'Confluence page';
    case 'pull-request':
      return `Pull request ${source.ref}`;
    case 'manual':
      return source.ref;
  }
}

export function SourceList({ sources }: { sources: DecisionSource[] }) {
  return (
    <Stack space="space.075">
      {sources.map((source) => (
        <Stack key={`${source.type}:${source.url}`} space="space.025">
          <Link href={source.url} openNewTab>
            {sourceLabel(source)}
          </Link>
          {source.quote ? (
            <Text>
              <Em>"{source.quote}"</Em>
            </Text>
          ) : null}
        </Stack>
      ))}
    </Stack>
  );
}
