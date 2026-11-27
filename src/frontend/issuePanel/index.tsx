import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  EmptyState,
  Inline,
  ModalTransition,
  SectionMessage,
  SectionMessageAction,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { makeInvoke } from '@forge/bridge';
import type { Decision } from '../../domain/decision';
import type { IssuePanelApi, IssuePanelData } from '../../shared/api';
import { DecisionSummary } from '../components/DecisionSummary';
import { LogDecisionForm } from '../components/LogDecisionForm';

const invoke = makeInvoke<IssuePanelApi>();

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: IssuePanelData };

function IssuePanel() {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [formOpen, setFormOpen] = useState(false);
  const [justLogged, setJustLogged] = useState<string | undefined>();

  const refresh = useCallback(() => {
    setLoad({ kind: 'loading' });
    invoke('getIssuePanel')
      .then((result) =>
        setLoad(result.ok ? { kind: 'ready', data: result.data } : { kind: 'error', message: result.message }),
      )
      .catch(() =>
        setLoad({ kind: 'error', message: "Couldn't load decisions for this issue. Reload the issue to try again." }),
      );
  }, []);

  useEffect(refresh, [refresh]);

  if (load.kind === 'loading') {
    return <Spinner label="Loading decisions" />;
  }

  if (load.kind === 'error') {
    return (
      <SectionMessage
        appearance="error"
        title="Couldn't load decisions"
        actions={[<SectionMessageAction key="retry" onClick={refresh}>Try again</SectionMessageAction>]}
      >
        <Text>{load.message}</Text>
      </SectionMessage>
    );
  }

  const { issue, decisions, accountId } = load.data;

  const onSaved = (decision: Decision) => {
    setFormOpen(false);
    setJustLogged(decision.key);
    setLoad({ kind: 'ready', data: { ...load.data, decisions: [decision, ...decisions] } });
  };

  const logButton = (
    <Button appearance="primary" onClick={() => setFormOpen(true)}>
      Log decision
    </Button>
  );

  return (
    <Stack space="space.200">
      {justLogged ? (
        <SectionMessage appearance="success">
          <Text>{justLogged} is in the decision log.</Text>
        </SectionMessage>
      ) : null}

      {decisions.length === 0 ? (
        <EmptyState
          header="No decisions linked to this issue yet"
          description="If a call was made here, log it so the reasoning stays findable."
          primaryAction={logButton}
        />
      ) : (
        <Stack space="space.300">
          {decisions.map((decision) => (
            <DecisionSummary key={decision.key} decision={decision} />
          ))}
          <Inline>{logButton}</Inline>
        </Stack>
      )}

      <ModalTransition>
        {formOpen ? (
          <LogDecisionForm
            issue={issue}
            accountId={accountId}
            onSubmit={(payload) => invoke('logDecision', payload)}
            onSaved={onSaved}
            onClose={() => setFormOpen(false)}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanel />
  </React.StrictMode>,
);
