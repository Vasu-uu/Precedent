import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  EmptyState,
  Heading,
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
import { DecisionForm } from '../components/DecisionForm';
import { DecisionSummary } from '../components/DecisionSummary';
import { RelatedDecisions } from '../components/RelatedDecisions';
import { ReviewQueue } from '../components/ReviewQueue';
import { reviewActions } from '../reviewActions';

const invoke = makeInvoke<IssuePanelApi>();
const review = reviewActions(invoke);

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

  const { issue, decisions, related, candidates, accountId } = load.data;
  const update = (change: Partial<IssuePanelData>) => setLoad({ kind: 'ready', data: { ...load.data, ...change } });

  const onLogged = (decision: Decision) => {
    setFormOpen(false);
    setJustLogged(decision.key);
    update({ decisions: [decision, ...decisions], related: related.filter((d) => d.key !== decision.key) });
  };

  const logButton = (
    <Button appearance={candidates.length > 0 ? 'default' : 'primary'} onClick={() => setFormOpen(true)}>
      Log decision
    </Button>
  );

  return (
    <Stack space="space.300">
      {candidates.length > 0 ? (
        <Stack space="space.100">
          <Heading as="h3" size="xsmall">
            {candidates.length === 1 ? 'A comment here reads like a decision' : 'Comments here read like decisions'}
          </Heading>
          <ReviewQueue
            candidates={candidates}
            accountId={accountId}
            actions={review}
            onChange={(next, confirmed) =>
              update({ candidates: next, ...(confirmed ? { decisions: [confirmed, ...decisions] } : {}) })
            }
          />
        </Stack>
      ) : null}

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

      {related.length > 0 ? <RelatedDecisions issueKey={issue.key} decisions={related} /> : null}

      <ModalTransition>
        {formOpen ? (
          <DecisionForm
            heading={`Log decision on ${issue.key}`}
            submitLabel="Log decision"
            accountId={accountId}
            initial={{ components: issue.components, labels: issue.labels }}
            componentOptions={issue.components}
            labelOptions={issue.labels}
            quoteHelp={`Optional. ${issue.key} is saved as the source; paste the line where the call was made.`}
            onSubmit={(values) => invoke('logDecision', values)}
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
    <IssuePanel />
  </React.StrictMode>,
);
