import type { DecisionInput } from '../../src/domain/decision';

export function sessionStorageDecision(overrides: Partial<DecisionInput> = {}): DecisionInput {
  return {
    title: 'Session storage moves from Redis to Postgres',
    outcome: 'Store user sessions in the primary Postgres cluster instead of Redis.',
    rationale:
      'Redis evictions logged users out during the March traffic spike, and we already run Postgres with point-in-time recovery. Session reads add about 2 ms at p95, which is within budget.',
    alternatives: [
      { option: 'Redis with persistence and a larger instance', whyNot: 'Still loses sessions on failover and doubles the cache bill.' },
      { option: 'Signed JWT sessions', whyNot: 'We need server-side revocation for the admin console.' },
    ],
    decidedOn: '2026-03-18',
    owner: '5b10a2844c20165700ede21g',
    scope: { projectKeys: ['MER'], components: ['auth'], labels: ['sessions'] },
    sources: [
      {
        type: 'jira-issue',
        url: 'https://meridian-demo.atlassian.net/browse/MER-42',
        ref: 'MER-42',
        quote: "Let's go with Postgres for sessions, since we already have PITR there.",
      },
    ],
    ...overrides,
  };
}

export function paginationDecision(overrides: Partial<DecisionInput> = {}): DecisionInput {
  return {
    title: 'Cursor-based pagination for the public API',
    outcome: 'All list endpoints in the public API use opaque cursors instead of page numbers.',
    rationale:
      'Offset pagination skipped and repeated bookings when new ones were inserted during a crawl, and deep offsets were slow on the bookings table.',
    alternatives: [{ option: 'Offset and limit', whyNot: 'Unstable under concurrent inserts and slow past page 200.' }],
    decidedOn: '2026-05-02',
    owner: '5b10ac8d82e05b22cc7d4ef5',
    scope: { projectKeys: ['MER'], components: ['public-api'], labels: ['pagination'] },
    sources: [
      {
        type: 'confluence-page',
        url: 'https://meridian-demo.atlassian.net/wiki/spaces/MER/pages/98321',
        ref: '98321',
      },
    ],
    ...overrides,
  };
}
