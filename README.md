# Precedent

Teams make decisions in Jira comments, Confluence pages and pull request threads, then lose them. Six months later someone reopens the same debate, or ships work that quietly contradicts an earlier call.

Precedent is a Forge app for Jira and Confluence that keeps a decision log next to the work, and a Rovo agent that answers "why did we do it this way?" from that log with cited sources.

## Status

Early development. Built so far, but not yet tested on a live site:

- A **Decisions** panel on Jira issues. It lists decisions linked to the issue, and **Log decision** records a new one with its outcome, rationale, rejected alternatives, owner, date and scope. The issue is always saved as the source.
- A **Decisions** page in each Jira project. It lists the project's decisions newest first, with search and a status filter. Opening a decision shows its full record. From there you can mark it superseded (pointing to the decision that replaced it) or reversed.
- **Candidate detection.** When a Jira comment, or a Confluence page in a space whose key matches a Jira project, reads like a decision ("we decided", "let's go with ... because ..."), it goes into a review queue. Detection is rule-based, with no language model, and tuned to flag fewer, surer passages. Questions, hedges and scheduling chatter are scored down. The rules are in `src/detection/decisionPhrases.ts`.
- **Review queue.** A **Needs review** tab on the project page, and a notice in the issue panel when one of the issue's comments was flagged. Each candidate shows the passage with the matched phrase in bold. **Confirm** opens the decision form, prefilled from the passage. **Dismiss** removes it, with undo. Nothing enters the log without a person confirming it.
- **Related decisions.** The issue panel lists accepted decisions whose wording overlaps the issue, labelled as related, not conflicting. **Check for conflict** opens the Precedent agent on that issue.
- **The Precedent Rovo agent.** It answers "why" questions from the decision log and cites each decision's key, status, date and sources. When nothing is recorded, it says so. It has four read-only actions: `find-decisions`, `get-decision`, `check-conflicts` and `related-work`.
- **MCP tools.** The same four actions are exposed through `rovo:mcp`, so other agents can query the log.
- **Related work.** For an issue or a decision, Precedent lists:
  - pull requests and deployments from the Teamwork Graph
  - Confluence pages, linked issues and people from Jira

  It falls back to Jira links, and says so, when the graph can't be read.
- **Confluence byline.** A **Decisions** item on each page lists decisions that cite the page. When the space key matches a Jira project, you can log a decision with the page as its source.

None of this has been tested on a live site yet. Known gaps:
- The Teamwork Graph query's node fields need checking against the live schema.
- Builds are not shown.
- Related-decision hints only refresh when an issue changes.

See `docs/decisions.md`.

## Development setup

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
- Related decisions use word overlap, not meaning. An issue that contradicts a decision using different words won't be linked to it.
- Teamwork Graph results cover pull requests and deployments. Builds aren't shown, and Confluence pages and people come from Jira links.
- UI Kit buttons can't take accessible labels, so repeated buttons such as **Confirm** on each candidate card don't name their item to screen readers.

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
