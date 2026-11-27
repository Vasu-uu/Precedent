# Build decisions and platform notes

Things we found while building Precedent that differ from the original brief, or that shape later phases. Newest first.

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
