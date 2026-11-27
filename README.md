# Precedent

Teams make decisions in Jira comments, Confluence pages and pull request threads, then lose them. Six months later someone reopens the same debate, or ships work that quietly contradicts an earlier call.

Precedent is a Forge app for Jira and Confluence that keeps a decision log next to the work, and a Rovo agent that answers "why did we do it this way?" from that log with cited sources.

## Status

Early development. Built so far, but not yet tested on a live site:

- A **Decisions** panel on Jira issues. It lists decisions linked to the issue, and **Log decision** records a new one with its outcome, rationale, rejected alternatives, owner, date and scope. The issue is always saved as the source.
- A **Decisions** page in each Jira project. It lists the project's decisions newest first, with search and a status filter. Opening a decision shows its full record. From there you can mark it superseded (pointing to the decision that replaced it) or reversed.
- A **Precedent** Rovo agent with its prompt in place. It has no actions yet, so it can't look anything up.

Candidate detection, the review queue, agent actions, MCP tools, the Confluence byline and the Teamwork Graph integration are not built yet.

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

`forge register` adds your app id to `manifest.yml`. `forge install` asks which site and product to install on; pick Jira.

To check your changes:

```sh
npm run typecheck
npm test
forge lint
```

## Repository layout

- `manifest.yml`: Forge modules, resources and permissions
- `src/backend`: Forge functions (resolvers, triggers, agent actions)
- `src/frontend`: UI Kit panels
- `resource/agent/prompt.txt`: the Rovo agent prompt
- `docs/decisions.md`: platform findings and build decisions
