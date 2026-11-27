/**
 * Demo content for a fictional B2B team, Meridian, building a scheduling API.
 * Comments use Jira wiki markup; page bodies use Confluence storage format.
 * `expect` records what candidate detection should do with each text; test/seedData.test.ts checks it.
 */

export type Expectation = 'decision' | 'decoy' | 'plain';

export interface SeedComment {
  body: string;
  expect: Expectation;
}

export interface SeedIssue {
  /** Stable id, stored as a `seed-<id>` label so reruns find the issue instead of creating it again. */
  id: string;
  summary: string;
  description: string;
  components: string[];
  labels: string[];
  comments: SeedComment[];
  relatesTo?: string[];
  pages?: string[];
}

export interface SeedPage {
  id: string;
  title: string;
  body: string;
  expect: Expectation;
}

export const COMPONENTS = ['auth', 'public-api', 'billing', 'webhooks', 'scheduling', 'calendar-sync', 'admin-console'];

export const PAGES: SeedPage[] = [
  {
    id: 'adr-007',
    title: 'ADR-007: Session storage in Postgres',
    expect: 'decision',
    body: `<h2>Status</h2><p>Accepted, 18 March 2026.</p>
<h2>Context</h2><p>During the March 4 booking spike Redis hit its memory limit and evicted session keys. Roughly 3,400 users were logged out mid-booking. Redis runs as a single cache node with no persistence; sessions were the only data in it we could not afford to lose.</p>
<h2>Decision</h2><p>We decided to move session storage from Redis to the primary Postgres cluster, because Postgres already has point-in-time recovery and failover, and session reads add about 2 ms at p95, which is inside the login latency budget.</p>
<h2>Alternatives considered</h2><ul><li><p>Redis with AOF persistence on a larger node: still drops sessions on failover and doubles the cache bill.</p></li><li><p>Signed JWT sessions: we need server-side revocation for the admin console.</p></li></ul>
<h2>Consequences</h2><p>Redis stays for rate limiting and availability caching only. A nightly job deletes expired session rows.</p>`,
  },
  {
    id: 'pagination-design',
    title: 'Design: Public API pagination',
    expect: 'decision',
    body: `<h2>Problem</h2><p>Partners crawling <code>/v2/bookings</code> with offset pagination report missing and duplicated bookings when new bookings land during the crawl. Deep offsets also time out past page 200 on the bookings table.</p>
<h2>Outcome</h2><p>We agreed that every list endpoint in the public API moves to opaque cursors, rather than page numbers, since cursors stay stable under concurrent inserts and keep queries on an index.</p>
<h2>Rollout</h2><ul><li><p>v2 endpoints accept both <code>page</code> and <code>cursor</code> until 1 March 2027.</p></li><li><p>New endpoints ship cursor-only.</p></li></ul>`,
  },
  {
    id: 'api-review-notes',
    title: 'Meeting notes: API review, 12 May 2026',
    expect: 'decision',
    body: `<p>Attendees: Priya Raman, Tomás Ortega, Ana Lima, Wen Zhou</p>
<h2>Notes</h2><ul><li><p>Usage check: 41 API keys still call v1, all of them partners on annual contracts.</p></li><li><p>Decision: API v1 is switched off on 30 June 2027. Partners get an email in January and a dashboard banner from March, and v1 receives security fixes only until then.</p></li><li><p>We decided to meet again on Thursday at 2pm to go through the partner email draft.</p></li></ul>
<h2>Actions</h2><ul><li><p>Ana: draft the partner email.</p></li><li><p>Wen: add v1 call counts to the admin console.</p></li></ul>`,
  },
  {
    id: 'billing-build-vs-buy',
    title: 'Billing: build or keep Stripe Billing',
    expect: 'decision',
    body: `<h2>Question</h2><p>Finance asked whether moving invoicing in-house would cut fees.</p>
<h2>Findings</h2><p>Stripe Billing fees were 0.4% of revenue last quarter. An in-house service would need tax calculation for 14 jurisdictions, dunning, credit notes and revenue recognition exports.</p>
<h2>Outcome</h2><p>We've decided against building invoicing in-house. Stripe Billing handles tax and dunning already, and rebuilding that would take most of a quarter for no change customers would notice.</p>`,
  },
  {
    id: 'webhooks-guarantees',
    title: 'Webhooks: delivery guarantees',
    expect: 'plain',
    body: `<h2>Current behaviour</h2><p>Webhooks are sent once, with a 5 second timeout and no retry. Partners have asked for retries since February.</p>
<h2>Open questions</h2><ul><li><p>How long should retries continue?</p></li><li><p>Do partners need ordering guarantees, or only at-least-once delivery?</p></li><li><p>Should we sign payloads with a per-endpoint secret?</p></li></ul>`,
  },
];

export const ISSUES: SeedIssue[] = [
  {
    id: 's01',
    summary: 'Users logged out during booking spikes',
    description:
      'On 4 March, between 09:00 and 09:20 UTC, about 3,400 users were logged out mid-booking. Redis memory hit 100% and the eviction policy removed session keys.',
    components: ['auth'],
    labels: ['sessions', 'incident'],
    pages: ['adr-007'],
    comments: [
      {
        expect: 'plain',
        body: 'Confirmed from the Redis metrics: evicted_keys jumped to 210k at 09:02. Sessions and availability cache share the same instance.',
      },
      {
        expect: 'decoy',
        body: 'Should we go with a bigger Redis node with persistence turned on, or move sessions somewhere durable?',
      },
      {
        expect: 'decision',
        body: 'We decided to move session storage from Redis to Postgres, because evictions keep logging people out and Postgres already has PITR and failover. Bigger Redis with AOF was ruled out: it still loses sessions on failover. Write-up in ADR-007.',
      },
    ],
  },
  {
    id: 's02',
    summary: 'Migrate session reads and writes to Postgres',
    description: 'Follow-up to the session incident. Add a sessions table, dual-write for a week, then switch reads.',
    components: ['auth'],
    labels: ['sessions'],
    relatesTo: ['s01'],
    comments: [
      { expect: 'plain', body: 'Dual-write is live in production. p95 for session reads from Postgres is 1.8 ms.' },
      { expect: 'plain', body: 'Reads switched over this morning. Redis session keys will expire on their own within 14 days.' },
    ],
  },
  {
    id: 's03',
    summary: 'Cache sessions in Redis to cut login latency',
    description:
      'Login takes about 40 ms longer than it did in February. Most of that is session lookups. Proposal: put sessions back in Redis as the primary store and keep Postgres as a backup, so lookups are in-memory again.',
    components: ['auth'],
    labels: ['sessions', 'performance'],
    comments: [],
  },
  {
    id: 's04',
    summary: 'Offset pagination for the v2 bookings endpoint',
    description: 'v2 needs pagination on /bookings before the partner launch.',
    components: ['public-api'],
    labels: ['pagination'],
    comments: [
      {
        expect: 'decision',
        body: 'We decided to keep offset pagination for v2, since every partner SDK already handles page and per_page and the launch is in three weeks.',
      },
    ],
  },
  {
    id: 's05',
    summary: 'Partners see duplicate bookings when paging through results',
    description: 'Two partners report duplicates and gaps when crawling /v2/bookings while new bookings are created.',
    components: ['public-api'],
    labels: ['pagination', 'partner-report'],
    relatesTo: ['s04'],
    pages: ['pagination-design'],
    comments: [
      { expect: 'plain', body: 'Reproduced: inserting a booking during a crawl shifts every later page by one row.' },
      {
        expect: 'decision',
        body: "Let's go with cursor-based pagination for every list endpoint in the public API, since offsets skip and repeat rows under concurrent inserts and deep offsets time out. This replaces the offset approach from the v2 launch.",
      },
    ],
  },
  {
    id: 's06',
    summary: 'Add cursor pagination to /v2/availability',
    description: 'Availability lists can return thousands of slots for large teams.',
    components: ['public-api', 'scheduling'],
    labels: ['pagination'],
    relatesTo: ['s05'],
    comments: [{ expect: 'plain', body: 'Cursor encodes (start_time, slot_id). Tests cover slots with identical start times.' }],
  },
  {
    id: 's07',
    summary: 'Retire API v1',
    description: 'v1 is three years old and blocks the auth refactor. Decide on a shutdown date and a partner plan.',
    components: ['public-api'],
    labels: ['deprecation'],
    pages: ['api-review-notes'],
    comments: [
      { expect: 'decoy', body: "We haven't decided on the date yet. Need numbers on who still calls v1 first." },
      { expect: 'plain', body: '41 API keys called v1 in the last 30 days. All are partners on annual contracts.' },
      {
        expect: 'decision',
        body: 'Decision: v1 is switched off on 30 June 2027. Partners get an email in January and a banner from March, and v1 only gets security fixes until then, so we can drop the legacy token format.',
      },
    ],
  },
  {
    id: 's08',
    summary: 'Show v1 call counts in the admin console',
    description: 'Support needs to see which customers still call v1.',
    components: ['admin-console', 'public-api'],
    labels: ['deprecation'],
    relatesTo: ['s07'],
    comments: [],
  },
  {
    id: 's09',
    summary: 'Evaluate moving invoicing off Stripe Billing',
    description: 'Finance wants to know whether in-house invoicing would lower fees.',
    components: ['billing'],
    labels: ['build-vs-buy'],
    pages: ['billing-build-vs-buy'],
    comments: [
      { expect: 'plain', body: 'Fees were 0.4% of revenue last quarter. Tax handling covers 14 jurisdictions today.' },
      {
        expect: 'decision',
        body: "We've decided against building invoicing in-house. Stripe Billing already handles tax and dunning, and rebuilding that would take most of a quarter for no change customers would notice.",
      },
    ],
  },
  {
    id: 's10',
    summary: 'Timezone handling in API responses',
    description: 'Some responses use the account timezone and some use UTC. Partners convert them inconsistently.',
    components: ['public-api', 'scheduling'],
    labels: ['timezones'],
    comments: [
      {
        expect: 'decision',
        body: 'Talked it through with Priya and Tomás: we agreed that every timestamp in the API is UTC with an explicit offset, rather than the account timezone, so clients never have to guess which one they got.',
      },
    ],
  },
  {
    id: 's11',
    summary: 'Retry failed webhook deliveries',
    description: 'Webhooks are sent once with a 5 second timeout. Partners lose events when their endpoint blips.',
    components: ['webhooks'],
    labels: ['reliability'],
    pages: ['webhooks-guarantees'],
    comments: [
      { expect: 'decoy', body: 'Maybe we go with retries for 72 hours? Open to other numbers, thoughts before Friday.' },
      {
        expect: 'decision',
        body: 'We agreed to retry failed webhooks with exponential backoff for 24 hours and to promise at-least-once delivery, not ordering, because ordering would need a per-endpoint queue and no partner has asked for it. Every payload carries an idempotency key.',
      },
    ],
  },
  {
    id: 's12',
    summary: 'Recurring holds on calendar slots',
    description: 'Customers want to hold the same slot every week without booking it.',
    components: ['scheduling', 'calendar-sync'],
    labels: ['holds'],
    comments: [
      {
        expect: 'decision',
        body: "We won't do recurring holds in this release. Two-way calendar sync has to land first, otherwise holds drift out of sync with Google and Outlook.",
      },
    ],
  },
  {
    id: 's13',
    summary: 'Rate limit the public API per key',
    description: 'One partner sent 1,800 requests per second on 2 June and slowed availability lookups for everyone.',
    components: ['public-api'],
    labels: ['rate-limiting', 'reliability'],
    comments: [
      { expect: 'decoy', body: 'Should we go with Redis for the rate limiter, or is Postgres fast enough for counters?' },
      {
        expect: 'decision',
        body: 'Going with a token bucket per API key in Redis: 50 requests per second with bursts to 100. Redis without persistence is enough here because counters are fine to lose on failover.',
      },
    ],
  },
  {
    id: 's14',
    summary: 'Booking confirmation emails arrive late',
    description: 'Confirmation emails take up to 6 minutes during peak hours.',
    components: ['scheduling'],
    labels: ['email'],
    comments: [
      { expect: 'plain', body: 'The email worker shares a queue with webhook sends. Splitting the queues should fix it.' },
      { expect: 'decoy', body: "Let's go with option B." },
    ],
  },
  {
    id: 's15',
    summary: 'Sprint planning for the availability rewrite',
    description: 'Plan the four sprints for the availability engine rewrite.',
    components: ['scheduling'],
    labels: ['planning'],
    comments: [
      { expect: 'decoy', body: 'We decided to meet Thursday at 2pm to go through the estimates.' },
      { expect: 'decoy', body: 'Going with the flow on this one, will update the ticket once QA has looked at it.' },
    ],
  },
  { id: 's16', summary: 'Google Calendar sync drops events with attachments', description: 'Events with Drive attachments fail to import with a 400 from the Calendar API.', components: ['calendar-sync'], labels: ['bug'], comments: [{ expect: 'plain', body: 'The attachments field needs supportsAttachments=true on the request. Fix is in review.' }] },
  { id: 's17', summary: 'Outlook sync: handle recurring event exceptions', description: 'Moved occurrences of a recurring Outlook event show up twice.', components: ['calendar-sync'], labels: ['bug'], comments: [] },
  { id: 's18', summary: 'Two-way calendar sync', description: 'Write bookings back to the host calendar and pick up changes made there.', components: ['calendar-sync', 'scheduling'], labels: ['holds'], relatesTo: ['s12'], comments: [{ expect: 'plain', body: 'Google push notifications are working in staging. Outlook subscriptions expire every three days, so we need a renewal job.' }] },
  { id: 's19', summary: 'Admin console: bulk cancel bookings', description: 'Support cancels bookings one at a time during venue closures.', components: ['admin-console'], labels: ['support'], comments: [] },
  { id: 's20', summary: 'Audit log for admin actions', description: 'Record who changed booking rules and when.', components: ['admin-console', 'auth'], labels: ['compliance'], comments: [{ expect: 'plain', body: 'Retention is still open. Legal will come back with a number.' }] },
  { id: 's21', summary: 'Invoice PDF shows the wrong VAT label for Ireland', description: 'Irish invoices say "GST" instead of "VAT".', components: ['billing'], labels: ['bug'], comments: [] },
  { id: 's22', summary: 'Proration when a team upgrades mid-cycle', description: 'Upgrades currently charge the full month.', components: ['billing'], labels: ['pricing'], comments: [{ expect: 'plain', body: 'Stripe Billing supports proration out of the box; we only need to pass proration_behavior.' }] },
  { id: 's23', summary: 'Webhook signature verification guide', description: 'Partners keep asking how to verify the signature header.', components: ['webhooks'], labels: ['docs'], comments: [] },
  { id: 's24', summary: 'Availability lookups slow for teams over 200 people', description: 'p95 for /v2/availability is 1.9 s for the largest teams.', components: ['scheduling', 'public-api'], labels: ['performance'], comments: [{ expect: 'plain', body: 'Most of the time goes into expanding recurring rules per person. Caching expanded rules per day should help.' }] },
  { id: 's25', summary: 'SSO login loops for Okta customers', description: 'Two customers see a redirect loop after the session migration.', components: ['auth'], labels: ['bug', 'sessions'], comments: [{ expect: 'plain', body: 'The session cookie domain changed in the migration. Fixed in 4.18.2.' }] },
  { id: 's26', summary: 'Booking page accessibility audit', description: 'External audit found 11 issues on the public booking page.', components: ['scheduling'], labels: ['accessibility'], comments: [] },
  { id: 's27', summary: 'OpenAPI spec out of date for /v2/holds', description: 'The spec is missing the expires_at field.', components: ['public-api'], labels: ['docs'], comments: [] },
  { id: 's28', summary: 'Partner sandbox resets every night', description: 'Partners lose test data overnight because the sandbox is rebuilt.', components: ['public-api'], labels: ['partner-report'], comments: [{ expect: 'plain', body: 'Rebuild is needed for the schema migrations. We could keep partner-created data in a separate schema.' }] },
  { id: 's29', summary: 'Dunning emails use the old brand', description: 'Stripe dunning emails still show the 2024 logo.', components: ['billing'], labels: ['email'], comments: [] },
  {
    id: 's30',
    summary: 'Page-number pagination for the new /v2/rooms endpoint',
    description:
      'Rooms lists are short, so page and per_page are simpler for partners than cursors. Add page-number pagination to /v2/rooms.',
    components: ['public-api'],
    labels: ['pagination'],
    comments: [],
  },
];
