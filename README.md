# Precedent

Teams make decisions in Jira comments, Confluence pages and pull request threads, then lose them. Six months later someone reopens the same debate, or ships work that quietly contradicts an earlier call.

Precedent is a Forge app for Jira and Confluence that keeps a decision log next to the work, and a Rovo agent that answers "why did we do it this way?" from that log with cited sources.

## How it works

**1. Capture.** Every decision is a structured record with:
- a key, such as `DEC-14`
- a one-line outcome, the rationale, and the alternatives considered with why each was rejected
- an owner, a date, a scope (project, components, labels)
- a link to every source

You can log one by hand from the **Decisions** panel on a Jira issue, or from the **Decisions** byline on a Confluence page.

**2. Detect, then confirm.** When a Jira comment or Confluence page reads like a decision ("we decided ... because ..."), Precedent queues it for review. It never adds it to the log on its own.
- Detection is rule-based, with no language model, and tuned to flag fewer, surer passages. Questions, hedges and scheduling chatter are scored down. The rules are in one file, `src/detection/decisionPhrases.ts`.
- Each queued passage shows the matched phrase in bold. **Confirm** opens the decision form prefilled from the passage; **Dismiss** removes it, with undo.
- The queue is the **Needs review** tab on the project's **Decisions** page. An issue's own flagged comments also show in its panel.

**3. Ask why.** The **Precedent** Rovo agent answers "why did we do it this way?" from the log.
- Every answer names the decision key, status and date, and links the source.
- If a decision was superseded, it says so first and points to its replacement.
- When nothing is recorded, it says "I couldn't find a recorded decision on this." The split between a real match and a merely nearby one is made in code, not left to the model.

**4. Catch drift.** When a new issue's wording overlaps an accepted decision, the issue panel lists it under **Related decisions**.
- Precedent never calls it a conflict. **Check for conflict** opens the agent, which says whether the issue contradicts, depends on, or only resembles each decision.

**5. Share with other agents.** The agent's four read-only actions are also exposed as MCP tools through `rovo:mcp`: `find-decisions`, `get-decision`, `check-conflicts` and `related-work`.
- `related-work` lists pull requests and deployments from the Teamwork Graph, plus Confluence pages, linked issues and people from Jira.
- It says which source each item came from, and falls back to Jira links when the graph can't be read.

**Permissions.** Decisions live in Forge app storage, outside Jira permissions. Every panel, page and agent action checks, as the current user, that they can see the issue, page or project before showing a decision.

**Status.** Built and unit-tested (`npm test`). Not yet verified end to end on a live site; `docs/test-plan.md` is the checklist for that. Platform findings and trade-offs are in `docs/decisions.md`.

## Install

Requirements:

- Node.js 22.23.4 or later, or 24.22.1 or later (required by the Forge CLI)
- An Atlassian site with Jira and Rovo activated
- An Atlassian API token for the Forge CLI

```sh
npm install -g @forge/cli
forge login
npm install
forge register
forge deploy
forge install
```

`forge register` adds your app id to `manifest.yml`. Run `forge install` twice, once for Jira and once for Confluence on the same site, so page detection and the Confluence byline work. Then, in Rovo chat, open Browse agents and enable Precedent.

## Demo data

`npm run seed` fills a test site with a fictional team, Meridian, building a scheduling API:
- 30 issues, with comment threads that contain nine real decisions and several decoys
- five Confluence pages: an ADR, a design doc, meeting notes and two working pages
- links between issues, and from issues to the pages

Precedent's decisions live in the app's own storage, which can't be written from outside the app. So the seed creates the conversations, and you build the log by confirming what Precedent detects. That's also the review flow worth showing.

1. In Jira, create a project with the key `MER`. In Confluence, create a space with the key `MER`. Install Precedent on both.
2. Create an API token at id.atlassian.com, under Security, API tokens.
3. Copy `.env.example` to `.env` and fill it in. `.env` is git-ignored; never commit the token.
4. Run `npm run seed`. Running it again is safe: it finds what it already created and adds only what's missing.
5. Wait about three minutes for events to arrive. Then open the project's **Decisions** page, **Needs review** tab, and confirm the detected decisions.
6. Mark the offset pagination decision as superseded by the cursor pagination decision. The seed script prints which issues they came from.

The script ends by printing the issues to open for the demo:
- one issue that quietly reverses the session storage decision
- one that goes against cursor pagination

Pull requests are not seeded: that needs a Bitbucket workspace linked to the site.

The full manual test plan is in `docs/test-plan.md`.

## What it can't do yet

- Detection is rule-based. It misses decisions phrased without any of its trigger phrases, and decisions that give no reason. By design it prefers missing a weak decision to flooding the queue.
- Confluence pages only reach the review queue when their space key matches a Jira project key.
- The same decision written up in both a comment and a page is queued twice. Duplicates across sources aren't merged; dismiss the second one.
- Related decisions use word overlap, not meaning. An issue that contradicts a decision using different words won't be linked to it.
- Teamwork Graph results cover pull requests and deployments. Builds aren't shown, and Confluence pages and people come from Jira links. The graph query's result fields still need checking against the live schema.
- Related decisions on an issue are recalculated when the issue changes or when a decision in its project changes, not continuously.
- UI Kit buttons can't take accessible labels, so repeated buttons such as **Confirm** on each candidate card don't name their item to screen readers.

## Development

To check your changes:

```sh
npm run typecheck
npm test
forge lint
```

## Repository layout

- `manifest.yml`: Forge modules, resources and permissions
- `src/domain`: decision and candidate types, input validation
- `src/detection`: candidate detection rules and text extraction
- `src/ranking`: BM25 search and related-decision selection
- `src/storage`: repositories on Forge custom entities
- `src/backend`: resolvers, triggers, Jira, Confluence and Teamwork Graph access
- `src/actions`: the agent and MCP actions
- `src/frontend`: UI Kit issue panel, project page and Confluence byline
- `resource/agent/prompt.txt`: the Rovo agent prompt
- `scripts`: demo seed content and script
- `docs/decisions.md`: platform findings and build decisions
- `docs/test-plan.md`: manual test plan
