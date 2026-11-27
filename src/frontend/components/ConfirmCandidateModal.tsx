import React, { useEffect, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  SectionMessage,
  Spinner,
  Text,
} from '@forge/react';
import type { Decision } from '../../domain/decision';
import type { ConfirmationDraft, DecisionFormValues, Outcome } from '../../shared/api';
import { DecisionForm } from './DecisionForm';
import { HighlightedExcerpt } from './HighlightedExcerpt';

export interface ConfirmActions {
  prepare: (candidateId: string) => Promise<Outcome<{ draft: ConfirmationDraft }>>;
  confirm: (candidateId: string, values: DecisionFormValues) => Promise<Outcome<{ decision: Decision }>>;
}

interface Props {
  candidateId: string;
  accountId: string;
  actions: ConfirmActions;
  onSaved: (decision: Decision) => void;
  onClose: () => void;
}

type DraftState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; draft: ConfirmationDraft };

export function ConfirmCandidateModal({ candidateId, accountId, actions, onSaved, onClose }: Props) {
  const [state, setState] = useState<DraftState>({ kind: 'loading' });

  useEffect(() => {
    actions
      .prepare(candidateId)
      .then((result) =>
        setState(result.ok ? { kind: 'ready', draft: result.draft } : { kind: 'error', message: result.message }),
      )
      .catch(() => setState({ kind: 'error', message: "Couldn't open this candidate. Check your connection and try again." }));
  }, [candidateId, actions]);

  if (state.kind !== 'ready') {
    return (
      <Modal onClose={onClose} label="Confirm decision">
        <ModalHeader>
          <ModalTitle>Confirm decision</ModalTitle>
        </ModalHeader>
        <ModalBody>
          {state.kind === 'loading' ? (
            <Spinner label="Preparing the form" />
          ) : (
            <SectionMessage appearance="error">
              <Text>{state.message}</Text>
            </SectionMessage>
          )}
        </ModalBody>
        <ModalFooter>
          <Button appearance="subtle" onClick={onClose}>
            Cancel
          </Button>
        </ModalFooter>
      </Modal>
    );
  }

  const { draft } = state;
  return (
    <DecisionForm
      heading="Confirm decision"
      submitLabel="Confirm"
      accountId={accountId}
      initial={draft.values}
      componentOptions={draft.componentOptions}
      labelOptions={draft.labelOptions}
      quoteHelp="Saved with the source link. Trim it to the line where the call was made."
      context={
        <SectionMessage appearance="information" title="Detected in the source">
          <HighlightedExcerpt excerpt={draft.candidate.excerpt} highlights={draft.candidate.highlights} />
        </SectionMessage>
      }
      onSubmit={(values) => actions.confirm(candidateId, values)}
      onSaved={onSaved}
      onClose={onClose}
    />
  );
}
