import { DECISION_KEY_PATTERN, DECISION_STATUSES, ISSUE_KEY_PATTERN, type Decision, type DecisionStatus } from '../domain/decision';
import { rankDecisions } from '../ranking/rankDecisions';
import { relatedDecisions } from '../ranking/relatedDecisions';
import { tokenize } from '../ranking/tokenize';
import { fetchIssueDetail } from '../backend/issueDetail';
import { AccessError } from '../backend/jiraAccess';
import { relatedWorkForIssue, type RelatedItem, type RelatedWork } from '../backend/relatedWork';
import { displayNames } from '../backend/userNames';
import { forgeDecisionRepository } from '../storage/forgeDecisionRepository';
import { formatForAgent } from './formatForAgent';
import { visibleToUser } from './projectVisibility';

/** Inputs arrive as top-level payload keys; `context` describes where the chat was opened. */
interface ActionPayload {
  context?: { cloudId?: string; jira?: { url?: string; issueKey?: unknown } };
  [input: string]: unknown;
}

const MAX_MATCHES = 5;
const MAX_NEARBY = 3;
const MAX_DESCRIPTION = 2000;
const MAX_ISSUES_PER_DECISION = 3;

const NO_DECISIONS_ON_SITE =
  'No decisions are recorded in Precedent for this site, or this chat is running outside the site where Precedent is installed. Decisions are logged from the Decisions panel on Jira issues.';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStatus(value: unknown): DecisionStatus | undefined {
  const lower = text(value).toLowerCase();
  return (DECISION_STATUSES as readonly string[]).includes(lower) ? (lower as DecisionStatus) : undefined;
}

/** The issue key from the input, or from the issue the chat was opened on. */
function issueKeyFrom(payload: ActionPayload, input: string): string | undefined {
  const typed = text(payload[input]).toUpperCase();
  if (ISSUE_KEY_PATTERN.test(typed)) return typed;
  const fromContext = payload.context?.jira?.issueKey;
  if (typeof fromContext === 'string' && ISSUE_KEY_PATTERN.test(fromContext)) return fromContext;
  const fromUrl = payload.context?.jira?.url?.match(/\/browse\/([A-Z][A-Z0-9_]+-\d+)/)?.[1];
  return fromUrl;
}

async function namesFor(decisions: Decision[]): Promise<Map<string, string>> {
  return displayNames(decisions.map((d) => d.owner));
}

/** Every action returns data rather than throwing, so the agent can relay what went wrong. */
async function answer<T extends object>(label: string, work: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AccessError) return { error: error.message };
    console.error(`${label} failed`, error);
    return { error: `Precedent couldn't complete ${label} just now. Try again in a moment.` };
  }
}

export function findDecisions(payload: ActionPayload) {
  return answer('find-decisions', async () => {
    const query = text(payload.query);
    if (tokenize(query).length === 0) {
      return { message: 'Search needs a few words about the decision, for example "session storage".' };
    }
    const projectKey = text(payload.projectKey).toUpperCase() || undefined;
    const status = asStatus(payload.status);
    const repository = forgeDecisionRepository();

    const pool = projectKey
      ? await repository.listForProject(projectKey, status)
      : (await repository.listRecent()).filter((d) => !status || d.status === status);
    if (pool.length === 0 && !projectKey && !status) return { matches: [], nearby: [], message: NO_DECISIONS_ON_SITE };

    const visible = await visibleToUser(pool);
    const ranked = rankDecisions(visible, { text: query, ...(projectKey ? { projectKey } : {}), now: Date.now() });
    const requiredTerms = Math.min(2, new Set(tokenize(query)).size);
    const strong = ranked.filter((r) => r.matchedTerms >= requiredTerms).slice(0, MAX_MATCHES);
    const nearby = ranked.filter((r) => !strong.includes(r)).slice(0, MAX_NEARBY);
    const names = await namesFor([...strong, ...nearby].map((r) => r.decision));

    return {
      query,
      matches: strong.map((r) => formatForAgent(r.decision, names, 'summary')),
      nearby: nearby.map((r) => formatForAgent(r.decision, names, 'summary')),
      ...(strong.length === 0
        ? { message: 'No recorded decision matches this question. Anything under "nearby" only shares a word or two with it.' }
        : {}),
    };
  });
}

export function getDecision(payload: ActionPayload) {
  return answer('get-decision', async () => {
    const key = text(payload.key).toUpperCase();
    if (!DECISION_KEY_PATTERN.test(key)) return { error: `"${text(payload.key)}" isn't a decision key. Keys look like DEC-14.` };
    const repository = forgeDecisionRepository();
    const found = await repository.get(key);
    const [decision] = found ? await visibleToUser([found]) : [];
    if (!decision) return { error: `${key} doesn't exist, or you don't have access to its project.` };

    const replacement = decision.supersededBy ? await repository.get(decision.supersededBy) : undefined;
    const [visibleReplacement] = replacement ? await visibleToUser([replacement]) : [];
    const names = await namesFor([decision, ...(visibleReplacement ? [visibleReplacement] : [])]);
    return {
      decision: formatForAgent(decision, names, 'full'),
      ...(visibleReplacement ? { replacedBy: formatForAgent(visibleReplacement, names, 'summary') } : {}),
    };
  });
}

export function checkConflicts(payload: ActionPayload) {
  return answer('check-conflicts', async () => {
    const issueKey = issueKeyFrom(payload, 'issueKey');
    if (!issueKey) return { error: 'Name the issue to check, for example MER-128.' };
    const issue = await fetchIssueDetail('user', issueKey);
    if (!issue) return { error: `${issueKey} doesn't exist, or you don't have access to it.` };

    const repository = forgeDecisionRepository();
    const [projectDecisions, linked] = await Promise.all([
      repository.listForProject(issue.projectKey),
      repository.listForTarget(issue.key),
    ]);
    const related = relatedDecisions(projectDecisions, issue, Date.now(), linked.map((d) => d.key));
    const names = await namesFor([...linked, ...related.map((r) => r.decision)]);

    return {
      issue: {
        key: issue.key,
        url: issue.url,
        summary: issue.summary,
        description: issue.description.slice(0, MAX_DESCRIPTION),
        components: issue.components,
        labels: issue.labels,
      },
      decisionsLinkedToIssue: linked.map((d) => formatForAgent(d, names, 'summary')),
      relatedDecisions: related.map((r) => formatForAgent(r.decision, names, 'full')),
      note:
        related.length === 0
          ? 'No accepted decision in this project shares enough wording with the issue to count as related.'
          : 'Related means the wording overlaps. Judge for each one whether the issue contradicts it, depends on it, or only resembles it.',
    };
  });
}

function mergeRelatedWork(results: RelatedWork[]): RelatedWork {
  const seen = new Set<string>();
  const items: RelatedItem[] = [];
  for (const item of results.flatMap((r) => r.items)) {
    const id = `${item.kind}|${item.url ?? item.title}`;
    if (!seen.has(id)) {
      seen.add(id);
      items.push(item);
    }
  }
  return {
    source: results.some((r) => r.source === 'teamwork-graph') ? 'teamwork-graph' : 'jira-links',
    items,
    notes: [...new Set(results.flatMap((r) => r.notes))],
  };
}

export function relatedWork(payload: ActionPayload) {
  return answer('related-work', async () => {
    const cloudId = payload.context?.cloudId;
    const typed = text(payload.key).toUpperCase();

    if (DECISION_KEY_PATTERN.test(typed)) {
      const found = await forgeDecisionRepository().get(typed);
      const [decision] = found ? await visibleToUser([found]) : [];
      if (!decision) return { error: `${typed} doesn't exist, or you don't have access to its project.` };
      const issueKeys = [
        ...new Set(decision.sources.filter((s) => s.type === 'jira-issue' || s.type === 'jira-comment').map((s) => s.ref)),
      ].slice(0, MAX_ISSUES_PER_DECISION);
      const issues = (await Promise.all(issueKeys.map((key) => fetchIssueDetail('user', key)))).filter(
        (issue) => issue !== undefined,
      );
      const names = await displayNames(issues.flatMap((i) => [i.assigneeAccountId ?? '', i.reporterAccountId ?? '']));
      const work = mergeRelatedWork(await Promise.all(issues.map((issue) => relatedWorkForIssue(issue, cloudId, names))));
      return { subject: decision.key, viaIssues: issues.map((i) => i.key), ...work };
    }

    const issueKey = issueKeyFrom(payload, 'key');
    if (!issueKey) return { error: 'Name an issue (for example MER-128) or a decision (for example DEC-14).' };
    const issue = await fetchIssueDetail('user', issueKey);
    if (!issue) return { error: `${issueKey} doesn't exist, or you don't have access to it.` };
    const names = await displayNames([issue.assigneeAccountId ?? '', issue.reporterAccountId ?? '']);
    return { subject: issue.key, ...(await relatedWorkForIssue(issue, cloudId, names)) };
  });
}
