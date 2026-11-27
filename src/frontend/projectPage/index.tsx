import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Stack, Tab, TabList, TabPanel, Tabs, useProductContext } from '@forge/react';
import { makeInvoke } from '@forge/bridge';
import type { ProjectPageApi } from '../../shared/api';
import { reviewActions } from '../reviewActions';
import { DecisionLogTab } from './DecisionLogTab';
import { NeedsReviewTab, type QueueState } from './NeedsReviewTab';

const invoke = makeInvoke<ProjectPageApi>();
const review = reviewActions(invoke);

function ProjectPage() {
  const context = useProductContext();
  const [queue, setQueue] = useState<QueueState>({ kind: 'loading' });
  const [logRefresh, setLogRefresh] = useState(0);

  const loadQueue = useCallback(() => {
    setQueue({ kind: 'loading' });
    invoke('listCandidates')
      .then((result) =>
        setQueue(result.ok ? { kind: 'ready', candidates: result.candidates } : { kind: 'error', message: result.message }),
      )
      .catch(() =>
        setQueue({ kind: 'error', message: "Couldn't load the review queue. Reload the page to try again." }),
      );
  }, []);

  useEffect(loadQueue, [loadQueue]);

  const reviewCount = queue.kind === 'ready' ? queue.candidates.length : 0;

  return (
    <Stack space="space.300">
      <Heading as="h1" size="large">
        Decisions
      </Heading>
      <Tabs id="precedent-project-tabs">
        <TabList>
          <Tab>Decision log</Tab>
          <Tab>{reviewCount > 0 ? `Needs review (${reviewCount})` : 'Needs review'}</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.200" grow="fill">
            <DecisionLogTab refreshKey={logRefresh} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <Stack space="space.200" grow="fill">
            <NeedsReviewTab
              queue={queue}
              accountId={context?.accountId ?? ''}
              actions={review}
              onRetry={loadQueue}
              onChange={(candidates, confirmed) => {
                setQueue({ kind: 'ready', candidates });
                if (confirmed) setLogRefresh((n) => n + 1);
              }}
            />
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <ProjectPage />
  </React.StrictMode>,
);
