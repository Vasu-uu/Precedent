import React from 'react';
import { Heading, Inline, List, ListItem, Stack, Strong, Tag, TagGroup, Text, User } from '@forge/react';
import type { Decision } from '../../domain/decision';
import { formatDay } from '../formatDate';
import { SourceList } from './SourceList';
import { StatusLozenge } from './StatusLozenge';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Stack space="space.075">
      <Heading as="h3" size="xsmall">
        {title}
      </Heading>
      {children}
    </Stack>
  );
}

export function DecisionDetail({ decision }: { decision: Decision }) {
  const scopeTags = [...decision.scope.projectKeys, ...decision.scope.components, ...decision.scope.labels];
  return (
    <Stack space="space.250">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <StatusLozenge status={decision.status} />
          {decision.supersededBy ? <Text>Superseded by {decision.supersededBy}.</Text> : null}
        </Inline>
        <Text>
          <Strong>{decision.outcome}</Strong>
        </Text>
        <Inline space="space.050" alignBlock="center" shouldWrap>
          <Text>Decided {formatDay(decision.decidedOn)} by</Text>
          <User accountId={decision.owner} />
        </Inline>
        {decision.confirmedBy !== decision.owner ? (
          <Inline space="space.050" alignBlock="center" shouldWrap>
            <Text>Logged by</Text>
            <User accountId={decision.confirmedBy} />
          </Inline>
        ) : null}
      </Stack>

      <Section title="Rationale">
        <Text>{decision.rationale}</Text>
      </Section>

      <Section title="Alternatives considered">
        {decision.alternatives.length === 0 ? (
          <Text>No alternatives were recorded.</Text>
        ) : (
          <List type="unordered">
            {decision.alternatives.map((alt) => (
              <ListItem key={alt.option}>
                <Text>
                  <Strong>{alt.option}</Strong>
                  {alt.whyNot ? `: ${alt.whyNot}` : ''}
                </Text>
              </ListItem>
            ))}
          </List>
        )}
      </Section>

      <Section title="Sources">
        <SourceList sources={decision.sources} />
      </Section>

      <Section title="Scope">
        <TagGroup>
          {scopeTags.map((tag) => (
            <Tag key={tag} text={tag} />
          ))}
        </TagGroup>
      </Section>
    </Stack>
  );
}
