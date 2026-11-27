# Build decisions and platform notes

Things we found while building Precedent that differ from the original brief, or that shape later phases. Newest first.

## 2026-11-27: Phase 4 seed and polish

**The seed creates conversations, not decisions.** Forge app storage can't be written from outside the app, and an import endpoint (a web trigger) would be a public write path into the log. So `npm run seed` creates issues, comments, pages and links through the product REST APIs, and the demo log is built by confirming detected candidates. `test/seedData.test.ts` checks every seeded comment and page against the real detector. It also checks the demo's related-decision moments using decisions built exactly as the confirm form would prefill them.

**Hints now notice new decisions.** A stored hint is reused only while it is newer than the last decision change in its project. Before this, an issue created before a decision was logged (the seed's contradicting issue, for one) kept an empty hint forever.

**Detection misses weakly worded decisions, on purpose.** Seeding found that "Going with X ... so Y" scored below the threshold. "Going with" is a weak phrase, and "so" is not a reason cue, because it is far more often filler. The seed text gives its reason with "because" instead; the rules were not loosened.

**Copy and accessibility pass.** No banned words, exclamation marks or emojis in UI strings; every input has a linked label. UI Kit's `Button` has no accessible-label prop, so repeated buttons can't name their item. Listed in the README and the test plan.

## 2026-11-27: Phase 3 agent, MCP and graph

**All four actions are `GET` and run as the asking user.** Each action checks project visibility with `asUser()` before returning a decision, because decisions live in app storage, outside Jira permissions. The docs don't say whether `asUser()` works inside a Rovo action; if it doesn't, the actions return a clear error instead of data, and this needs a rethink at first deploy.

**Actions return data, never throw.** Errors come back as `{ error }` and the prompt tells the agent to relay them. An empty site comes back as a message saying no decisions are recorded, or that the chat is running outside the site where Precedent is installed. That covers the stateless case where Rovo runs an action from another context.

**"Found" versus "nearby" is decided in code, not by the agent.** `find-decisions` splits results into `matches` (sharing at least two distinct words with the question) and `nearby` (weaker overlap), and adds a message when there are no matches. The agent can't present a one-word overlap as an answer.

**Teamwork Graph covers pull requests and deployments only.** The curated queries have no field for Confluence pages, builds or people linked to a work item, so those always come from Jira: issue links, remote links, assignee and reporter. Builds are not shown. The graph is called as the user, as the docs require.

**The graph query's node fields are unverified.** The curated field names (`jiraWorkItemLinkedExternalPullRequests`, `jiraWorkItemLinkedExternalDeployments`) are documented. The fields inside `ExternalPullRequest` and `ExternalDeployment` are a best guess, kept in `src/backend/teamworkGraphQuery.ts`, and must be checked in the schema explorer on first deploy. Any error or failed call falls back to Jira links, with a note saying so. An empty graph result also adds a note, because a missing scope returns empty rather than failing.

**The Jira remote links response shape is from memory.** The REST reference page couldn't be read. The parser is defensive and treats any link with `/wiki/` in its URL as a Confluence page.

**Related decisions need real overlap.** A decision counts as related to an issue when it shares at least three distinct words, or two plus a matching component or label. Only accepted decisions qualify, and ones already linked to the issue are left out. The panel calls them "related", never "conflicting".

**Hints are stored per issue and computed lazily.** Issue create and update events refresh a stored hint. Issues that haven't changed since install get one computed the first time their panel opens. Hints aren't refreshed when a new decision is logged, so a new decision shows up on an existing issue only after the issue is next edited. That's acceptable for now; a scheduled refresh can come later.

**"Check for conflict" uses `rovo.open` and is hidden when Rovo is off.** The docs don't say whether the prompt is sent or only prefilled, or whether the user must enable the agent first. The button shows a hint about enabling the agent if opening fails.

**Confluence byline files decisions under the Jira project matching the space key.** Same rule as page detection. Where no such project is visible to the user, the byline explains that and offers no form.

**`app.rovo` metadata is in place now**, ahead of the January 5, 2027 requirement for apps that define `rovo:mcp`.

## 2026-11-27: Phase 2 detection and review

**Comment text comes from REST, not the event.** The events reference doesn't show the comment object's fields, so the trigger takes only the issue key and comment id from the event and reads the comment with `GET /rest/api/2/issue/{key}/comment/{id}`. API v2 returns wiki markup, which is simpler to turn into text than ADF. Quoted blocks and code are dropped before scoring, because a quote is someone else's words. If the event turns out to carry different field names, the handler logs a warning instead of failing.

**Restricted sources are never queued.** The review queue is visible to everyone who can browse the project. Comments with a visibility restriction and pages with read restrictions are skipped, so their text can't leak into the queue.

**Confluence pages queue on the Jira project with the same key as their space.** The queue lives on the Jira project page, and a Confluence space has no built-in link to a Jira project. Pages in spaces without a matching project key are ignored. For pages to be scanned at all, the app has to be installed on Confluence as well as Jira.

**One candidate per comment or page, and reviews stick.** A candidate's id is the comment or page id, so an edit updates the same candidate instead of adding another. An edit that removes the decision language removes an open candidate. A deleted comment does the same. A dismissed or confirmed candidate is never reopened or overwritten by later edits. For long pages, only the strongest passage is queued.

**Known gap: two reviewers confirming the same candidate at the same moment could create two decisions.** Both pass the "still open" check before either marks it confirmed. KVS transactions with conditions could close this; not worth the complexity until it happens.

**Not handled yet: trashed pages.** The trashed-page event needs `write:confluence-content`, which Precedent doesn't otherwise need. A candidate from a page that is later trashed stays in the queue until someone dismisses it.

**Scopes to confirm at first deploy.** The docs didn't name the exact scopes for the Confluence v2 page endpoint or the v1 restrictions endpoint. The manifest declares `read:confluence-content.summary`, `read:confluence-content.all` and `read:page:confluence`; `forge lint` will say if any are wrong or missing.

**Events can take up to 3 minutes to arrive**, so a new comment won't show in the queue straight away.

## 2026-11-27: Phase 1 storage and permissions

**Staying on KVS custom entities, not Forge SQL.** Project listing and status filtering map directly onto two partitioned indexes (`by-project`, `by-project-status`, both ranged on `updatedAt`). Search loads up to 500 decisions for a project and ranks them in memory with BM25, which is fast at that size and keeps one code path for the project page, the issue hints and the agent. If a project ever passes 500 decisions, the page says so and search covers only the 500 most recently updated. Revisit with Forge SQL if that limit becomes real.

**Every decision has one primary project.** Index partitions can't use arrays (`any` attributes can't be indexed), so `scope.projectKeys[0]` is stored as `projectKey` for indexing. Decisions logged from an issue always take that issue's project as primary.

**Entity integers are 32-bit, so timestamps are `float`.** Millisecond timestamps overflow a 32-bit integer.

**Storage keys can't contain `|`.** The documented key pattern is `[a-zA-Z0-9:._\s-#]`, so link keys use `#` (`MER-42#DEC-3`). The in-memory test store enforces the same pattern.

**Every stored field is declared as an attribute.** The docs don't say whether undeclared fields are rejected, so we declare all of them. `test/manifest.test.ts` fails if `StoredDecision` gains a field the manifest doesn't declare, or if an index drifts from `src/storage/entities.ts`.

**Decision keys are allocated without a lock.** A counter in KVS gives the next number; the decision is written with `FAIL_IF_EXISTS`, and on a clash we try the next number. Two people logging at once get consecutive keys, never the same one. The conflict error code isn't documented, so a failed write is only treated as a clash after re-reading the key.

**Access follows Jira permissions.** Decisions live in app storage, which Jira permissions don't cover. Every resolver call first reads the issue or project as the current user (`asUser`), and fails if they can't see it. Status changes on the project page are limited to decisions scoped to that project. Anyone who can browse the project can mark a decision superseded or reversed; every change records who made it and when. A stricter rule (for example, only the owner or project admins) can come later if teams ask for it.

**Added fields beyond the brief's model:** `statusChangedAt` and `statusChangedBy`, so a superseded or reversed decision shows who changed it.

## 2026-11-27: Phase 0 findings from the Forge docs

**Forge CLI needs Node 22.23.4+ or 24.22.1+.** `@forge/cli` 16 refuses to run on Node 22.14. The `engines` field in `package.json` records the supported range.

**Runtime is `nodejs24.x`.** The manifest reference lists it as recommended; 22.x and 20.x are still accepted.

**React stays on 18.** `@forge/react` 12 depends on `react@^18.2.0`, so we pin React 18 rather than the current 19.

**`rovo:mcp` is Preview, not EAP, and needs `app.rovo` metadata.** From January 5, 2027, any app that defines `rovo:mcp` (or `rovo:skill`) must also define `app.rovo` with a `tag` (max 8 chars), `description` (max 100 chars) and `keywords`. We will add it in Phase 3 together with the module. Third-party MCP clients reach the app at `https://mcp.atlassian.com/forge/<appId>`, and a site admin has to turn that exposure on.

**Teamwork Graph runs as the user only.** The docs state Forge apps can't call the Teamwork Graph API as the app; calls go through `api.asUser().requestTeamworkGraph()` (backend) or `requestTeamworkGraph()` from `@forge/bridge` (frontend). Consequences:
- The `related-work` action must run in the invoking user's context. Event triggers cannot use the graph, so issue hints are built from decision-log ranking only.
- Missing scopes return success with missing rows, not an error. This matches the brief's warning: empty graph results always trigger the Jira-links fallback.
- Scopes are per object type (`read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:pull-request:external`, ...). The product-wide `read:graph:jira` and `read:graph:confluence` scopes are being retired and will not be used.
- Raw Cypher queries are not available to new apps; we use curated or persisted queries.

**Agent actions: only `GET` actions are invoked from automation.** The `action` docs confirm that `CREATE`, `UPDATE`, `DELETE` and `TRIGGER` actions are skipped when an agent runs from an automation rule. All Precedent actions are `GET`; writes stay in the UI panels.

**`rovo.open` only opens agents from the same app.** "Check for conflict" will call `rovo.open({ type: 'forge', agentKey: 'precedent-agent', agentName: 'Precedent', prompt })`, guarded by `rovo.isEnabled()` so the button is hidden on sites without Rovo.

**Storage uses `@forge/kvs` with custom entities declared under `app.storage.entities`.** Limits: 20 entities, 7 indexes per entity, 50 attributes per entity. Entities cannot be deleted once deployed, so the entity schema will be settled in Phase 1 before the first deploy that includes it.

**Rovo must be activated on the dev site.** The Rovo agent tutorial requires Rovo to be active before agents appear in chat. `forge install --demo-site` gives a 90-day demo site; whether it has Rovo on by default is not documented and has to be checked by hand.

**No `app.id` in the committed manifest yet.** The CLI could not run on this machine during Phase 0, so the manifest was written by hand from the current module reference. `forge register` adds the app id.
