import React from 'react';
import { EmptyState, SectionMessage, SectionMessageAction, Spinner, Stack, Text } from '@forge/react';
import type { Candidate } from '../../domain/candidate';
import type { Decision } from '../../domain/decision';
import { ReviewQueue, type ReviewActions } from '../components/ReviewQueue';

export type QueueState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; candidates: Candidate[] };

interface Props {
  queue: QueueState;
  accountId: string;
  actions: ReviewActions;
  onRetry: () => void;
  onChange: (candidates: Candidate[], confirmed?: Decision) => void;
}

export function NeedsReviewTab({ queue, accountId, actions, onRetry, onChange }: Props) {
  if (queue.kind === 'loading') return <Spinner label="Loading the review queue" />;

  if (queue.kind === 'error') {
    return (
      <SectionMessage
        appearance="error"
        title="Couldn't load the review queue"
        actions={[
          <SectionMessageAction key="retry" onClick={onRetry}>
            Try again
          </SectionMessageAction>,
        ]}
      >
        <Text>{queue.message}</Text>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.200">
      <Text>
        Comments and pages that read like decisions, strongest first. Confirm adds one to the log; dismiss removes it
        from this list.
      </Text>
      {queue.candidates.length === 0 ? (
        <EmptyState
          header="Nothing to review"
          description="When a comment in this project or a page in the Confluence space with the same key reads like a decision, it shows up here."
        />
      ) : null}
      <ReviewQueue candidates={queue.candidates} accountId={accountId} actions={actions} onChange={onChange} />
    </Stack>
  );
}
