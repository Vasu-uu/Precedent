# Precedent

Teams make decisions in Jira comments, Confluence pages and pull request threads, then lose them. Six months later someone reopens the same debate, or ships work that quietly contradicts an earlier call.

Precedent is a Forge app for Jira and Confluence that keeps a decision log next to the work, and a Rovo agent that answers "why did we do it this way?" from that log with cited sources.

## Status

Early development. What works today:

- A **Decisions** panel on Jira issues (empty for now).
- A **Precedent** Rovo agent with its prompt in place. It has no actions yet, so it can't look anything up.

The decision log, candidate detection, review queue, agent actions, MCP tools and Teamwork Graph integration are not built yet.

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
