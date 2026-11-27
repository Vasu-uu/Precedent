import React, { useEffect, useState } from 'react';
import { Button, Heading, Inline, SectionMessage, Stack, Text } from '@forge/react';
import { rovo } from '@forge/bridge';
import type { Decision } from '../../domain/decision';
import { DecisionSummary } from './DecisionSummary';

const AGENT = { type: 'forge' as const, agentKey: 'precedent-agent', agentName: 'Precedent' };

interface Props {
  issueKey: string;
  decisions: Decision[];
}

/** Decisions whose wording overlaps the issue. Worded as "related" on purpose: overlap isn't conflict. */
export function RelatedDecisions({ issueKey, decisions }: Props) {
  const [rovoEnabled, setRovoEnabled] = useState(false);
  const [openError, setOpenError] = useState(false);

  useEffect(() => {
    rovo
      .isEnabled()
      .then(setRovoEnabled)
      .catch(() => setRovoEnabled(false));
  }, []);

  async function checkForConflict() {
    setOpenError(false);
    try {
      await rovo.open({
        ...AGENT,
        prompt: `Check ${issueKey} against the recorded decisions. For each related decision, say whether ${issueKey} contradicts it, depends on it, or only resembles it, and why.`,
      });
    } catch {
      setOpenError(true);
    }
  }

  return (
    <Stack space="space.150">
      <Heading as="h3" size="xsmall">
        Related decisions
      </Heading>
      <Text size="small">
        These accepted decisions use similar wording to this issue. Check whether the work still fits them.
      </Text>
      {decisions.map((decision) => (
        <DecisionSummary key={decision.key} decision={decision} />
      ))}
      {rovoEnabled ? (
        <Inline>
          <Button onClick={checkForConflict}>Check for conflict</Button>
        </Inline>
      ) : null}
      {openError ? (
        <SectionMessage appearance="warning">
          <Text>
            Couldn't open the Precedent agent. In Rovo chat, open Browse agents and enable Precedent, then try again.
          </Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
}
