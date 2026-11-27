import React from 'react';
import { Inline, Stack, Strong, Text, User } from '@forge/react';
import type { Decision } from '../../domain/decision';
import { formatDay } from '../formatDate';
import { SourceList } from './SourceList';
import { StatusLozenge } from './StatusLozenge';

/** Compact view of a decision for narrow surfaces such as the issue panel. */
export function DecisionSummary({ decision }: { decision: Decision }) {
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text>
          <Strong>{decision.key}</Strong> {decision.title}
        </Text>
        <StatusLozenge status={decision.status} />
      </Inline>
      {decision.supersededBy ? <Text>Superseded by {decision.supersededBy}.</Text> : null}
      <Text>{decision.outcome}</Text>
      <Inline space="space.050" alignBlock="center" shouldWrap>
        <Text>Decided {formatDay(decision.decidedOn)} by</Text>
        <User accountId={decision.owner} />
      </Inline>
      <SourceList sources={decision.sources} />
    </Stack>
  );
}
