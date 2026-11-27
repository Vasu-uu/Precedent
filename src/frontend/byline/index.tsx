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
import type { BylineApi, BylineData } from '../../shared/api';
import { DecisionForm } from '../components/DecisionForm';
import { DecisionSummary } from '../components/DecisionSummary';

const invoke = makeInvoke<BylineApi>();

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: BylineData };

function Byline() {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [formOpen, setFormOpen] = useState(false);
  const [justLogged, setJustLogged] = useState<string | undefined>();

  const refresh = useCallback(() => {
    setLoad({ kind: 'loading' });
    invoke('getByline')
      .then((result) =>
        setLoad(result.ok ? { kind: 'ready', data: result.data } : { kind: 'error', message: result.message }),
      )
      .catch(() =>
        setLoad({ kind: 'error', message: "Couldn't load decisions for this page. Reload the page to try again." }),
      );
  }, []);

  useEffect(refresh, [refresh]);

  if (load.kind === 'loading') return <Spinner label="Loading decisions" />;

  if (load.kind === 'error') {
    return (
      <SectionMessage
        appearance="error"
        title="Couldn't load decisions"
        actions={[
          <SectionMessageAction key="retry" onClick={refresh}>
            Try again
          </SectionMessageAction>,
        ]}
      >
        <Text>{load.message}</Text>
      </SectionMessage>
    );
  }

  const { page, decisions, projectKey, accountId } = load.data;

  const onLogged = (decision: Decision) => {
    setFormOpen(false);
    setJustLogged(decision.key);
    setLoad({ kind: 'ready', data: { ...load.data, decisions: [decision, ...decisions] } });
  };

  const logButton = projectKey ? (
    <Button appearance="primary" onClick={() => setFormOpen(true)}>
      Log decision
    </Button>
  ) : undefined;

  return (
    <Stack space="space.200">
      {justLogged ? (
        <SectionMessage appearance="success">
          <Text>{justLogged} is in the decision log, with this page as its source.</Text>
        </SectionMessage>
      ) : null}

      {decisions.length === 0 ? (
        <EmptyState
          header="No decisions cite this page yet"
          description={
            projectKey
              ? `If this page records a decision, log it. It will be filed under ${projectKey}.`
              : `Decisions are filed under a Jira project, and no project you can see has the key ${page.spaceKey.toUpperCase()}. Log decisions from a Jira issue instead.`
          }
          {...(logButton ? { primaryAction: logButton } : {})}
        />
      ) : (
        <Stack space="space.300">
          {decisions.map((decision) => (
            <DecisionSummary key={decision.key} decision={decision} />
          ))}
          {logButton ? <Inline>{logButton}</Inline> : null}
        </Stack>
      )}

      <ModalTransition>
        {formOpen && projectKey ? (
          <DecisionForm
            heading={`Log decision from "${page.title}"`}
            submitLabel="Log decision"
            accountId={accountId}
            componentOptions={[]}
            labelOptions={[]}
            quoteHelp="Optional. This page is saved as the source; paste the passage where the call was made."
            onSubmit={(values) => invoke('logDecisionFromPage', values)}
            onSaved={onLogged}
            onClose={() => setFormOpen(false)}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Byline />
  </React.StrictMode>,
);
