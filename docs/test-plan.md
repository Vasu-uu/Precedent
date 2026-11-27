# Manual test plan

Run this on a clean site after `forge deploy` and `forge install` on both Jira and Confluence, and after `npm run seed`. Issue keys below are the seed's stable ids; the seed script prints the real keys when it finishes.

Record the date, site and app version at the top of each run. A step passes only if everything under "Expect" is true and the browser console shows no errors.

## Setup checks

| # | Do | Expect |
|---|----|--------|
| 0.1 | Open Rovo chat, Browse agents | Precedent is listed. Enable it. |
| 0.2 | Open any seeded issue | A **Decisions** panel is available on the issue. |
| 0.3 | Open the project's apps menu | A **Decisions** page is listed. |
| 0.4 | Open any page in the seeded Confluence space | A **Decisions** byline item shows under the title. |

## 1. Review queue (detected candidates)

| # | Do | Expect |
|---|----|--------|
| 1.1 | Wait 3 minutes after seeding, open Decisions page, **Needs review** tab | 8 or more candidates, highest score first. The tab label shows the count. |
| 1.2 | Read each candidate | The matched phrase is bold in the excerpt. The source link opens the right comment or page. The author is shown. |
| 1.3 | Check decoys are absent | None of these appear: "meet Thursday at 2pm", "Should we go with Redis", "haven't decided on the date", "Let's go with option B", "Maybe we go with retries", "Going with the flow". |
| 1.4 | **Dismiss** a candidate | It leaves the list. A message offers **Undo**. |
| 1.5 | **Undo** | The candidate returns in score order. |
| 1.6 | **Confirm** the s01 candidate (sessions) | The form opens with title, outcome and rationale prefilled, and the excerpt shown above. Components show `auth`. Confirming takes under 30 seconds. |
| 1.7 | Submit | A success message names the new key (for example DEC-1). The candidate leaves the queue. The **Decision log** tab shows it. |
| 1.8 | Confirm the remaining genuine candidates | Each gets the next key. No key is reused. |
| 1.9 | Edit a dismissed comment so it still reads like a decision | It does not come back to the queue. |
| 1.10 | Add a new comment "We decided to drop the legacy CSV export because nobody has used it since March." on any issue | Within 3 minutes it appears in the queue and in that issue's panel. |
| 1.11 | Delete that comment | Its open candidate disappears from the queue. |

## 2. Log a decision by hand

| # | Do | Expect |
|---|----|--------|
| 2.1 | Open s19 (bulk cancel), **Log decision** | The form opens with the issue's components and labels selected and you as owner. |
| 2.2 | Submit with every field empty | Each required field shows a specific error. Nothing is saved. |
| 2.3 | Fill title, outcome, rationale, one alternative with a reason; submit | The decision appears in the panel with status Accepted, today's date, owner, and a link to s19. |
| 2.4 | Add an alternative with a reason but no name | "Name each alternative, or remove the empty one." |

## 3. Decision log, supersede, reverse

| # | Do | Expect |
|---|----|--------|
| 3.1 | Decision log tab, no search | Decisions newest first. Each row shows key, title, outcome, status lozenge, date, owner. |
| 3.2 | Search "session storage" | The sessions decision is first. Caption reads "Best matches first". |
| 3.3 | Search "kubernetes" | Empty state "No decisions match" with a hint to change the filter. |
| 3.4 | Open the s04 decision (offset pagination), **Mark superseded**, pick the s05 decision (cursors) | Status becomes Superseded and the record says "Superseded by DEC-n". |
| 3.5 | Filter by Superseded | Only the s04 decision shows. |
| 3.6 | Open any accepted decision, **Mark reversed**, confirm | Status becomes Reversed. It ranks lower in search. |
| 3.7 | Try to supersede a decision with itself (only accepted others are offered) | Not possible from the UI. |

## 4. Related decisions and conflict check

| # | Do | Expect |
|---|----|--------|
| 4.1 | Open s03 "Cache sessions in Redis to cut login latency" | The panel's **Related decisions** section lists the sessions decision. The word "conflict" appears only on the button. |
| 4.2 | Open s30 "Page-number pagination for the new /v2/rooms endpoint" | The cursor pagination decision is listed as related. The superseded offset decision is not. |
| 4.3 | Open s26 (booking page accessibility audit) | No related decisions section. |
| 4.4 | On s03, **Check for conflict** | Rovo chat opens with Precedent and a prompt about s03. The answer names DEC key, status, date and source, and says whether s03 contradicts, depends on or resembles it. |
| 4.5 | On a site with Rovo off | The **Check for conflict** button is hidden. |

## 5. Agent

| # | Ask Precedent | Expect |
|---|----|--------|
| 5.1 | "Why did we move sessions to Postgres?" | Answer leads with the outcome, cites the DEC key, status Accepted, the date and a link to the source. |
| 5.2 | "Show the alternatives that were rejected" | Bigger Redis with AOF and JWT sessions, each with why not. |
| 5.3 | "Why did we choose Kubernetes for the workers?" | "I couldn't find a recorded decision on this." Any nearby decisions are labelled as nearby, not as answers. |
| 5.4 | "What did we decide about offset pagination?" | Says first that it was superseded, and points to the cursor decision. |
| 5.5 | "What work is linked to DEC-n?" (sessions) | Lists ADR-007, linked issues and people, and says whether items came from the Teamwork Graph or Jira links. |
| 5.6 | Ask about a decision in a project the test user can't browse | It is not mentioned. |

## 6. MCP

| # | Do | Expect |
|---|----|--------|
| 6.1 | As site admin, enable third-party MCP access for Precedent | The app is reachable at `https://mcp.atlassian.com/forge/<appId>`. |
| 6.2 | From an MCP client, list tools | find-decisions, get-decision, check-conflicts, related-work. |
| 6.3 | Call find-decisions with `{"query": "session storage"}` | Same matches as the agent, as JSON. |

## 7. Confluence byline

| # | Do | Expect |
|---|----|--------|
| 7.1 | On ADR-007, open **Decisions** | Decisions that cite the page, if any. Otherwise an empty state saying decisions will be filed under MER. |
| 7.2 | **Log decision** from the "Webhooks: delivery guarantees" page | The decision is saved with the page as its source and appears in the MER decision log. |
| 7.3 | Open the byline in a space whose key matches no Jira project | The empty state explains that and no form is offered. |

## 8. States and errors

| # | Do | Expect |
|---|----|--------|
| 8.1 | Throttle the network to slow 3G and open each surface | A labelled spinner shows while loading. |
| 8.2 | Open the project page as a user without browse permission | A specific error, not a blank page. |
| 8.3 | Open the issue panel on a fresh project with no decisions | "No decisions linked to this issue yet" with **Log decision**. |
| 8.4 | Needs review with an empty queue | "Nothing to review" with an explanation. |

## 9. Accessibility

| # | Do | Expect |
|---|----|--------|
| 9.1 | Use only the keyboard to log a decision, confirm a candidate and supersede a decision | Every control is reachable and operable. Focus is visible. Esc closes modals. |
| 9.2 | Use a screen reader on the decision form | Every field announces its label. Errors are read with their field. |
| 9.3 | Known limitation | UI Kit buttons don't accept an accessible label, so repeated buttons ("Remove" on alternative rows, "Confirm"/"Dismiss" on candidate cards) don't say which item they act on. |

## 10. Install from a second account

| # | Do | Expect |
|---|----|--------|
| 10.1 | Share the install link with a second Atlassian account that admins another test site; install following only the README | Install succeeds. Every section above passes on that site after seeding. |
