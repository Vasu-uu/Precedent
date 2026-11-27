import React from 'react';
import { Box, Button, Inline, Link, LoadingButton, Stack, Text, User, xcss } from '@forge/react';
import type { Candidate } from '../../domain/candidate';
import { HighlightedExcerpt } from './HighlightedExcerpt';

const cardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.200',
});

function sourceLabel(candidate: Candidate): string {
  return candidate.sourceType === 'jira-comment'
    ? `Comment on ${candidate.sourceRef}: ${candidate.sourceTitle}`
    : `Confluence page: ${candidate.sourceTitle}`;
}

interface Props {
  candidate: Candidate;
  dismissing: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function CandidateCard({ candidate, dismissing, onConfirm, onDismiss }: Props) {
  return (
    <Box xcss={cardStyle}>
      <Stack space="space.150">
        <HighlightedExcerpt excerpt={candidate.excerpt} highlights={candidate.highlights} />
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Link href={candidate.url} openNewTab>
            {sourceLabel(candidate)}
          </Link>
          {candidate.authorAccountId ? (
            <Inline space="space.050" alignBlock="center">
              <Text size="small">by</Text>
              <User accountId={candidate.authorAccountId} />
            </Inline>
          ) : null}
        </Inline>
        <Inline space="space.100">
          <Button appearance="primary" onClick={onConfirm}>
            Confirm
          </Button>
          <LoadingButton appearance="subtle" isLoading={dismissing} onClick={onDismiss}>
            Dismiss
          </LoadingButton>
        </Inline>
      </Stack>
    </Box>
  );
}
