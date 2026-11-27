import React, { useEffect, useState } from 'react';
import {
  Button,
  Label,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import type { Decision } from '../../domain/decision';
import type { Outcome } from '../../shared/api';
import { DecisionDetail } from './DecisionDetail';

type DecisionResult = Outcome<{ decision: Decision }>;

export interface DecisionModalActions {
  listReplacementOptions: (key: string) => Promise<Outcome<{ decisions: Decision[] }>>;
  supersede: (key: string, replacementKey: string) => Promise<DecisionResult>;
  reverse: (key: string) => Promise<DecisionResult>;
}

interface Props {
  decision: Decision;
  actions: DecisionModalActions;
  onChanged: (decision: Decision) => void;
  onClose: () => void;
}

type Mode = 'view' | 'supersede' | 'reverse';
type Option = { label: string; value: string };

const NETWORK_ERROR = "Couldn't reach Precedent. Check your connection and try again.";

export function DecisionModal({ decision, actions, onChanged, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('view');
  const [options, setOptions] = useState<Option[] | undefined>();
  const [replacement, setReplacement] = useState<Option | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode !== 'supersede' || options) return;
    actions
      .listReplacementOptions(decision.key)
      .then((result) => {
        if (result.ok) {
          setOptions(result.decisions.map((d) => ({ label: `${d.key}: ${d.title}`, value: d.key })));
        } else {
          setError(result.message);
          setOptions([]);
        }
      })
      .catch(() => {
        setError(NETWORK_ERROR);
        setOptions([]);
      });
  }, [mode, options, actions, decision.key]);

  async function run(change: () => Promise<DecisionResult>) {
    setSaving(true);
    setError(undefined);
    try {
      const result = await change();
      if (result.ok) {
        onChanged(result.decision);
        setMode('view');
      } else {
        setError(result.message);
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  const back = () => {
    setMode('view');
    setError(undefined);
  };

  return (
    <Modal onClose={onClose} width="large" label={`${decision.key}: ${decision.title}`}>
      <ModalHeader>
        <ModalTitle>
          {decision.key}: {decision.title}
        </ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.200">
          {error ? (
            <SectionMessage appearance="error">
              <Text>{error}</Text>
            </SectionMessage>
          ) : null}

          {mode === 'view' ? <DecisionDetail decision={decision} /> : null}

          {mode === 'supersede' ? (
            <Stack space="space.100">
              <Text>
                Pick the accepted decision that replaces {decision.key}. {decision.key} stays in the log, marked as
                superseded, and points to its replacement.
              </Text>
              {options === undefined ? (
                <Spinner label="Loading decisions" />
              ) : options.length === 0 ? (
                <Text>There are no other accepted decisions in this project. Log the new decision first.</Text>
              ) : (
                <Stack space="space.050">
                  <Label labelFor="replacement-decision">Replaced by</Label>
                  <Select
                    id="replacement-decision"
                    options={options}
                    value={replacement}
                    onChange={(selected: Option | null) => setReplacement(selected)}
                  />
                </Stack>
              )}
            </Stack>
          ) : null}

          {mode === 'reverse' ? (
            <SectionMessage appearance="warning" title={`Mark ${decision.key} as reversed?`}>
              <Text>
                Use this when the team undid the decision without replacing it. It stays in the log, ranked lower in
                search, and is shown as no longer in force.
              </Text>
            </SectionMessage>
          ) : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        {mode === 'view' ? (
          <>
            {decision.status === 'accepted' ? (
              <>
                <Button appearance="subtle" onClick={() => setMode('reverse')}>
                  Mark reversed
                </Button>
                <Button appearance="subtle" onClick={() => setMode('supersede')}>
                  Mark superseded
                </Button>
              </>
            ) : null}
            <Button appearance="primary" onClick={onClose}>
              Close
            </Button>
          </>
        ) : null}

        {mode === 'supersede' ? (
          <>
            <Button appearance="subtle" onClick={back}>
              Back
            </Button>
            <LoadingButton
              appearance="primary"
              isLoading={saving}
              isDisabled={!replacement}
              onClick={() => replacement && run(() => actions.supersede(decision.key, replacement.value))}
            >
              Mark superseded
            </LoadingButton>
          </>
        ) : null}

        {mode === 'reverse' ? (
          <>
            <Button appearance="subtle" onClick={back}>
              Back
            </Button>
            <LoadingButton appearance="warning" isLoading={saving} onClick={() => run(() => actions.reverse(decision.key))}>
              Mark reversed
            </LoadingButton>
          </>
        ) : null}
      </ModalFooter>
    </Modal>
  );
}
