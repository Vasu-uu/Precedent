import React from 'react';
import { Lozenge } from '@forge/react';
import type { DecisionStatus } from '../../domain/decision';

const APPEARANCE = {
  accepted: { appearance: 'success', label: 'Accepted' },
  superseded: { appearance: 'moved', label: 'Superseded' },
  reversed: { appearance: 'removed', label: 'Reversed' },
} as const;

export function StatusLozenge({ status }: { status: DecisionStatus }) {
  const { appearance, label } = APPEARANCE[status];
  return <Lozenge appearance={appearance}>{label}</Lozenge>;
}
