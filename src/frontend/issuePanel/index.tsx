import React, { useEffect, useState } from 'react';
import ForgeReconciler, { EmptyState, SectionMessage, Spinner, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import type { IssuePanelState } from '../../backend/issuePanelResolver';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; state: IssuePanelState };

function IssuePanel() {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    // Without invoke metadata, the bridge resolves to the resolver's plain return value.
    invoke<IssuePanelState>('getIssuePanelState')
      .then((state) => setLoad({ kind: 'ready', state: state as IssuePanelState }))
      .catch(() => setLoad({ kind: 'error' }));
  }, []);

  if (load.kind === 'loading') {
    return <Spinner label="Loading decisions" />;
  }

  if (load.kind === 'error') {
    return (
      <SectionMessage appearance="error" title="Couldn't load decisions">
        <Text>Reload the issue to try again.</Text>
      </SectionMessage>
    );
  }

  return (
    <EmptyState
      header="No decisions linked to this issue yet"
      description={`Decisions that mention ${load.state.issueKey} will be listed here.`}
    />
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanel />
  </React.StrictMode>,
);
