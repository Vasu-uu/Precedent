import React, { useState } from 'react';
import { ModalTransition, SectionMessage, SectionMessageAction, Stack, Text } from '@forge/react';
import type { Candidate } from '../../domain/candidate';
import type { Decision } from '../../domain/decision';
import type { Outcome } from '../../shared/api';
import { CandidateCard } from './CandidateCard';
import { ConfirmCandidateModal, type ConfirmActions } from './ConfirmCandidateModal';

export interface ReviewActions extends ConfirmActions {
  dismiss: (candidateId: string) => Promise<Outcome<{ candidate: Candidate }>>;
  restore: (candidateId: string) => Promise<Outcome<{ candidate: Candidate }>>;
}

interface Props {
  candidates: Candidate[];
  accountId: string;
  actions: ReviewActions;
  /** Called with the new queue after any change, and with the decision when one is confirmed. */
  onChange: (candidates: Candidate[], confirmed?: Decision) => void;
}

type Notice =
  | { kind: 'dismissed'; candidate: Candidate }
  | { kind: 'confirmed'; decisionKey: string }
  | { kind: 'error'; message: string };

const NETWORK_ERROR = "Couldn't reach Precedent. Check your connection and try again.";

export function ReviewQueue({ candidates, accountId, actions, onChange }: Props) {
  const [confirming, setConfirming] = useState<string | undefined>();
  const [dismissing, setDismissing] = useState<string | undefined>();
  const [notice, setNotice] = useState<Notice | undefined>();

  async function dismiss(candidate: Candidate) {
    setDismissing(candidate.id);
    try {
      const result = await actions.dismiss(candidate.id);
      if (result.ok) {
        onChange(candidates.filter((c) => c.id !== candidate.id));
        setNotice({ kind: 'dismissed', candidate });
      } else {
        setNotice({ kind: 'error', message: result.message });
      }
    } catch {
      setNotice({ kind: 'error', message: NETWORK_ERROR });
    } finally {
      setDismissing(undefined);
    }
  }

  async function undo(candidate: Candidate) {
    try {
      const result = await actions.restore(candidate.id);
      if (result.ok) {
        onChange([...candidates, result.candidate].sort((a, b) => b.score - a.score));
        setNotice(undefined);
      } else {
        setNotice({ kind: 'error', message: result.message });
      }
    } catch {
      setNotice({ kind: 'error', message: NETWORK_ERROR });
    }
  }

  function confirmed(decision: Decision) {
    const id = confirming;
    setConfirming(undefined);
    setNotice({ kind: 'confirmed', decisionKey: decision.key });
    onChange(
      candidates.filter((c) => c.id !== id),
      decision,
    );
  }

  return (
    <Stack space="space.200">
      {notice?.kind === 'dismissed' ? (
        <SectionMessage
          appearance="information"
          actions={[
            <SectionMessageAction key="undo" onClick={() => undo(notice.candidate)}>
              Undo
            </SectionMessageAction>,
          ]}
        >
          <Text>Dismissed. It won't be suggested again unless you undo.</Text>
        </SectionMessage>
      ) : null}
      {notice?.kind === 'confirmed' ? (
        <SectionMessage appearance="success">
          <Text>{notice.decisionKey} is in the decision log.</Text>
        </SectionMessage>
      ) : null}
      {notice?.kind === 'error' ? (
        <SectionMessage appearance="error">
          <Text>{notice.message}</Text>
        </SectionMessage>
      ) : null}

      {candidates.map((candidate) => (
        <CandidateCard
          key={candidate.id}
          candidate={candidate}
          dismissing={dismissing === candidate.id}
          onConfirm={() => setConfirming(candidate.id)}
          onDismiss={() => dismiss(candidate)}
        />
      ))}

      <ModalTransition>
        {confirming ? (
          <ConfirmCandidateModal
            candidateId={confirming}
            accountId={accountId}
            actions={actions}
            onSaved={confirmed}
            onClose={() => setConfirming(undefined)}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
}
