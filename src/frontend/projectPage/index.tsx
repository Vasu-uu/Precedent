import React, { useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Button,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Label,
  ModalTransition,
  SectionMessage,
  SectionMessageAction,
  Select,
  Stack,
  Text,
  Textfield,
  User,
} from '@forge/react';
import { makeInvoke } from '@forge/bridge';
import type { Decision, DecisionStatus } from '../../domain/decision';
import type { ProjectPageApi } from '../../shared/api';
import { MAX_PROJECT_DECISIONS } from '../../storage/decisionRepository';
import { DecisionModal, type DecisionModalActions } from '../components/DecisionModal';
import { StatusLozenge } from '../components/StatusLozenge';
import { formatDay } from '../formatDate';

const invoke = makeInvoke<ProjectPageApi>();

const SEARCH_DELAY_MS = 300;

type StatusOption = { label: string; value: DecisionStatus | 'all' };
const STATUS_OPTIONS: StatusOption[] = [
  { label: 'All statuses', value: 'all' },
  { label: 'Accepted', value: 'accepted' },
  { label: 'Superseded', value: 'superseded' },
  { label: 'Reversed', value: 'reversed' },
];
const ALL_STATUSES = STATUS_OPTIONS[0]!;

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; decisions: Decision[]; truncated: boolean };

const modalActions: DecisionModalActions = {
  listReplacementOptions: (key) => invoke('listReplacementOptions', { key }),
  supersede: (key, replacementKey) => invoke('supersedeDecision', { key, replacementKey }),
  reverse: (key) => invoke('reverseDecision', { key }),
};

function ProjectPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusOption>(ALL_STATUSES);
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [open, setOpen] = useState<Decision | undefined>();
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      setList({ kind: 'loading' });
      invoke('listDecisions', { query, ...(status.value === 'all' ? {} : { status: status.value }) })
        .then((result) => {
          if (!current) return;
          setList(
            result.ok
              ? { kind: 'ready', decisions: result.decisions, truncated: result.truncated }
              : { kind: 'error', message: result.message },
          );
        })
        .catch(() => {
          if (current) setList({ kind: 'error', message: "Couldn't load the decision log. Reload the page to try again." });
        });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, status, reloadToken]);

  const filtered = query.trim().length > 0 || status.value !== 'all';

  const rows = useMemo(() => {
    if (list.kind !== 'ready') return [];
    return list.decisions.map((decision) => ({
      key: decision.key,
      cells: [
        {
          key: 'key',
          content: (
            <Button appearance="subtle" spacing="compact" onClick={() => setOpen(decision)}>
              {decision.key}
            </Button>
          ),
        },
        {
          key: 'decision',
          content: (
            <Stack space="space.025">
              <Text>{decision.title}</Text>
              <Text size="small">{decision.outcome}</Text>
            </Stack>
          ),
        },
        { key: 'status', content: <StatusLozenge status={decision.status} /> },
        { key: 'decided', content: <Text>{formatDay(decision.decidedOn)}</Text> },
        { key: 'owner', content: <User accountId={decision.owner} /> },
      ],
    }));
  }, [list]);

  const onChanged = (changed: Decision) => {
    setOpen(changed);
    setReloadToken((token) => token + 1);
  };

  const emptyView = filtered ? (
    <EmptyState
      header="No decisions match"
      description="Try fewer words, or set the status filter to All statuses."
    />
  ) : (
    <EmptyState
      header="No decisions logged for this project yet"
      description="Open an issue where a call was made and use Log decision in its Decisions panel."
    />
  );

  return (
    <Stack space="space.300">
      <Heading as="h1" size="large">
        Decision log
      </Heading>

      <Inline space="space.200" alignBlock="end" shouldWrap>
        <Stack space="space.050" grow="fill">
          <Label labelFor="decision-search">Search decisions</Label>
          <Textfield
            id="decision-search"
            value={query}
            placeholder="For example: session storage"
            onChange={(e) => setQuery(String(e.target.value ?? ''))}
          />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="decision-status">Status</Label>
          <Select
            id="decision-status"
            options={STATUS_OPTIONS}
            value={status}
            onChange={(selected: StatusOption | null) => setStatus(selected ?? ALL_STATUSES)}
          />
        </Stack>
      </Inline>

      {list.kind === 'error' ? (
        <SectionMessage
          appearance="error"
          title="Couldn't load the decision log"
          actions={[
            <SectionMessageAction key="retry" onClick={() => setReloadToken((token) => token + 1)}>
              Try again
            </SectionMessageAction>,
          ]}
        >
          <Text>{list.message}</Text>
        </SectionMessage>
      ) : (
        <DynamicTable
          caption={query.trim() ? 'Best matches first' : 'Newest first'}
          head={{
            cells: [
              { key: 'key', content: 'Key' },
              { key: 'decision', content: 'Decision' },
              { key: 'status', content: 'Status' },
              { key: 'decided', content: 'Decided' },
              { key: 'owner', content: 'Owner' },
            ],
          }}
          rows={rows}
          isLoading={list.kind === 'loading'}
          rowsPerPage={25}
          emptyView={emptyView}
        />
      )}

      {list.kind === 'ready' && list.truncated ? (
        <Text size="small">Showing the {MAX_PROJECT_DECISIONS} most recently updated decisions. Search to find older ones.</Text>
      ) : null}

      <ModalTransition>
        {open ? (
          <DecisionModal
            decision={open}
            actions={modalActions}
            onChanged={onChanged}
            onClose={() => setOpen(undefined)}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <ProjectPage />
  </React.StrictMode>,
);
