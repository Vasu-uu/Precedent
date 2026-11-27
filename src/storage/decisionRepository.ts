import {
  type Decision,
  type DecisionInput,
  type DecisionStatus,
  DECISION_KEY_PATTERN,
  decisionKey,
} from '../domain/decision';
import {
  DECISION_INDEXES,
  DECISION_LINK_INDEXES,
  type DecisionLink,
  type StoredDecision,
} from './entities';
import type { CounterStore, EntityStore } from './entityStore';

export type DecisionErrorCode = 'not-found' | 'invalid-transition';

export class DecisionError extends Error {
  constructor(
    readonly code: DecisionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DecisionError';
  }
}

export interface DecisionRepositoryDeps {
  decisions: EntityStore<StoredDecision>;
  links: EntityStore<DecisionLink>;
  sequence: CounterStore;
  now: () => number;
  /** Called after a decision is created or changes status, so cached hints can tell they're stale. */
  onChanged?: (decision: Decision) => Promise<void>;
}

const MAX_KEY_ATTEMPTS = 50;
const PAGE_SIZE = 100;
export const MAX_PROJECT_DECISIONS = 500;

function toDecision(key: string, stored: StoredDecision): Decision {
  const { projectKey: _primaryProject, ...decision } = stored;
  return { key, ...decision };
}

function toStored(decision: Decision): StoredDecision {
  const { key: _key, ...rest } = decision;
  const projectKey = decision.scope.projectKeys[0];
  if (projectKey === undefined) throw new Error(`${decision.key} has no project.`);
  return { ...rest, projectKey };
}

/** The things a decision is linked to, so the issue panel and byline can look decisions up by them. */
export function linkTargets(decision: Pick<DecisionInput, 'sources'>): string[] {
  const targets = decision.sources.flatMap((source) => {
    switch (source.type) {
      case 'jira-issue':
      case 'jira-comment':
        return [source.ref];
      case 'confluence-page':
        return [`confluence-page:${source.ref}`];
      default:
        return [];
    }
  });
  return [...new Set(targets)];
}

function linkKey(targetRef: string, key: string): string {
  return `${targetRef}#${key}`;
}

export function createDecisionRepository(deps: DecisionRepositoryDeps) {
  const { decisions, links, sequence, now, onChanged } = deps;

  async function load(key: string): Promise<Decision> {
    const stored = DECISION_KEY_PATTERN.test(key) ? await decisions.get(key) : undefined;
    if (!stored) throw new DecisionError('not-found', `${key} doesn't exist.`);
    return toDecision(key, stored);
  }

  async function listIndex(index: string, partition: string[]): Promise<Decision[]> {
    const found: Decision[] = [];
    let cursor: string | undefined;
    do {
      const page = await decisions.queryIndex(index, {
        partition,
        limit: PAGE_SIZE,
        newestFirst: true,
        ...(cursor ? { cursor } : {}),
      });
      found.push(...page.items.map(({ key, value }) => toDecision(key, value)));
      cursor = page.nextCursor;
    } while (cursor && found.length < MAX_PROJECT_DECISIONS);
    return found.slice(0, MAX_PROJECT_DECISIONS);
  }

  async function save(decision: Decision): Promise<Decision> {
    await decisions.put(decision.key, toStored(decision));
    await onChanged?.(decision);
    return decision;
  }

  async function changeStatus(
    decision: Decision,
    status: DecisionStatus,
    actor: string,
    supersededBy?: string,
  ): Promise<Decision> {
    const at = now();
    const { supersededBy: _previous, ...rest } = decision;
    return save({
      ...rest,
      status,
      ...(supersededBy ? { supersededBy } : {}),
      statusChangedAt: at,
      statusChangedBy: actor,
      updatedAt: at,
    });
  }

  return {
    async create(
      input: DecisionInput,
      options: { confirmedBy: string; createdFrom: Decision['createdFrom'] },
    ): Promise<Decision> {
      const at = now();
      let next = (await sequence.read()) + 1;
      for (let attempt = 0; attempt < MAX_KEY_ATTEMPTS; attempt += 1, next += 1) {
        const decision: Decision = {
          ...input,
          key: decisionKey(next),
          status: 'accepted',
          confirmedBy: options.confirmedBy,
          createdFrom: options.createdFrom,
          createdAt: at,
          updatedAt: at,
        };
        // Two people logging at once race for the same number; the loser moves to the next free one.
        if (await decisions.create(decision.key, toStored(decision))) {
          await sequence.raiseTo(next);
          for (const targetRef of linkTargets(decision)) {
            await links.put(linkKey(targetRef, decision.key), { targetRef, decisionKey: decision.key });
          }
          await onChanged?.(decision);
          return decision;
        }
      }
      throw new Error('Couldn\'t assign a decision key. Try again.');
    },

    async get(key: string): Promise<Decision | undefined> {
      try {
        return await load(key);
      } catch (error) {
        if (error instanceof DecisionError && error.code === 'not-found') return undefined;
        throw error;
      }
    },

    /** Newest first. Capped at MAX_PROJECT_DECISIONS so ranking stays in memory. */
    async listForProject(projectKey: string, status?: DecisionStatus): Promise<Decision[]> {
      const index = status ? DECISION_INDEXES.byProjectStatus : DECISION_INDEXES.byProject;
      return listIndex(index.name, status ? [projectKey, status] : [projectKey]);
    },

    /** Every project, newest first, for site-wide search. Callers filter by what the user can see. */
    async listRecent(): Promise<Decision[]> {
      return listIndex(DECISION_INDEXES.byUpdated.name, []);
    },

    async getMany(keys: string[]): Promise<Decision[]> {
      const valid = keys.filter((key) => DECISION_KEY_PATTERN.test(key));
      const records = await decisions.getMany(valid);
      return records.map(({ key, value }) => toDecision(key, value));
    },

    /** Decisions linked to an issue key or `confluence-page:<id>`, newest first. */
    async listForTarget(targetRef: string): Promise<Decision[]> {
      const page = await links.queryIndex(DECISION_LINK_INDEXES.byTarget.name, {
        partition: [targetRef],
        limit: PAGE_SIZE,
      });
      const keys = page.items.map(({ value }) => value.decisionKey);
      const records = await decisions.getMany(keys);
      return records
        .map(({ key, value }) => toDecision(key, value))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async supersede(key: string, replacementKey: string, actor: string): Promise<Decision> {
      if (key === replacementKey) {
        throw new DecisionError('invalid-transition', 'A decision can\'t supersede itself.');
      }
      const [decision, replacement] = await Promise.all([load(key), load(replacementKey)]);
      if (decision.status !== 'accepted') {
        throw new DecisionError('invalid-transition', `${key} is already ${decision.status}.`);
      }
      if (replacement.status !== 'accepted') {
        throw new DecisionError(
          'invalid-transition',
          `${replacementKey} is ${replacement.status}, so it can't replace another decision.`,
        );
      }
      return changeStatus(decision, 'superseded', actor, replacementKey);
    },

    async reverse(key: string, actor: string): Promise<Decision> {
      const decision = await load(key);
      if (decision.status !== 'accepted') {
        throw new DecisionError('invalid-transition', `${key} is already ${decision.status}.`);
      }
      return changeStatus(decision, 'reversed', actor);
    },
  };
}

export type DecisionRepository = ReturnType<typeof createDecisionRepository>;
