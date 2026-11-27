# Build decisions and platform notes

Things we found while building Precedent that differ from the original brief, or that shape later phases. Newest first.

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
