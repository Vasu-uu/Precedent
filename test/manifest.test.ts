import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { DecisionLink, StoredCandidate, StoredDecision } from '../src/storage/entities';
import {
  CANDIDATE_ENTITY,
  CANDIDATE_INDEXES,
  DECISION_ENTITY,
  DECISION_INDEXES,
  DECISION_LINK_ENTITY,
  DECISION_LINK_INDEXES,
} from '../src/storage/entities';

interface ManifestEntity {
  name: string;
  attributes: Record<string, { type: string }>;
  indexes: Array<{ name: string; partition?: string[]; range?: string[] }>;
}

const manifest = parse(readFileSync(join(__dirname, '..', 'manifest.yml'), 'utf8'));
const entities: ManifestEntity[] = manifest.app.storage.entities;
const entity = (name: string) => entities.find((e) => e.name === name);

// Every stored field, so a new field can't ship without a manifest attribute.
const DECISION_FIELDS: Record<keyof StoredDecision, true> = {
  projectKey: true, status: true, title: true, outcome: true, rationale: true, alternatives: true,
  decidedOn: true, owner: true, confirmedBy: true, scope: true, sources: true, supersededBy: true,
  createdFrom: true, createdAt: true, updatedAt: true, statusChangedAt: true, statusChangedBy: true,
};
const LINK_FIELDS: Record<keyof DecisionLink, true> = { targetRef: true, decisionKey: true };
const CANDIDATE_FIELDS: Record<keyof StoredCandidate, true> = {
  projectKey: true, status: true, score: true, sourceType: true, sourceRef: true, sourceTitle: true, url: true,
  excerpt: true, highlights: true, detectedPhrases: true, authorAccountId: true, detectedAt: true,
  reviewedBy: true, reviewedAt: true, decisionKey: true,
};

describe('manifest storage entities', () => {
  it.each([
    [DECISION_ENTITY, DECISION_FIELDS, DECISION_INDEXES],
    [DECISION_LINK_ENTITY, LINK_FIELDS, DECISION_LINK_INDEXES],
    [CANDIDATE_ENTITY, CANDIDATE_FIELDS, CANDIDATE_INDEXES],
  ] as const)('%s matches src/storage/entities.ts', (name, fields, indexes) => {
    const declared = entity(name);
    expect(declared).toBeDefined();
    expect(Object.keys(declared!.attributes).sort()).toEqual(Object.keys(fields).sort());
    for (const index of Object.values(indexes)) {
      expect(declared!.indexes).toContainEqual({
        name: index.name,
        ...(index.partition.length > 0 ? { partition: [...index.partition] } : {}),
        range: [index.range],
      });
    }
  });

  it('stores timestamps as float, since entity integers are 32-bit', () => {
    const decision = entity(DECISION_ENTITY)!.attributes;
    for (const field of ['createdAt', 'updatedAt', 'statusChangedAt']) expect(decision[field]?.type).toBe('float');
    const candidate = entity(CANDIDATE_ENTITY)!.attributes;
    for (const field of ['detectedAt', 'reviewedAt', 'score']) expect(candidate[field]?.type).toBe('float');
  });

  it('never indexes an attribute of type any', () => {
    for (const declared of entities) {
      for (const index of declared.indexes) {
        for (const attribute of [...(index.partition ?? []), ...(index.range ?? [])]) {
          expect(declared.attributes[attribute]?.type).not.toBe('any');
        }
      }
    }
  });
});

describe('manifest modules', () => {
  const functionKeys = new Set(manifest.modules.function.map((f: { key: string }) => f.key));

  it('points every resolver and trigger at a function that exists', () => {
    const uiModules = [
      ...manifest.modules['jira:issuePanel'],
      ...manifest.modules['jira:projectPage'],
      ...manifest.modules['confluence:contentBylineItem'],
    ];
    for (const module of uiModules) expect(functionKeys).toContain(module.resolver.function);
    for (const trigger of manifest.modules.trigger) expect(functionKeys).toContain(trigger.function);
  });

  it('points every function handler at an exported function', async () => {
    for (const fn of manifest.modules.function as Array<{ handler: string }>) {
      const separator = fn.handler.lastIndexOf('.');
      const exported = await import(`../src/${fn.handler.slice(0, separator)}`);
      expect(typeof exported[fn.handler.slice(separator + 1)], fn.handler).toBe('function');
    }
  });
});

describe('manifest Rovo modules', () => {
  const actions: Array<{ key: string; actionVerb: string; function: string }> = manifest.modules.action;
  const actionKeys = actions.map((a) => a.key);

  it('keeps every agent action read-only, since only GET actions run reliably from chat and automation', () => {
    for (const action of actions) expect(action.actionVerb, action.key).toBe('GET');
  });

  it('lists only defined actions on the agent and the MCP server', () => {
    for (const key of manifest.modules['rovo:agent'][0].actions) expect(actionKeys).toContain(key);
    for (const key of manifest.modules['rovo:mcp'][0].tools) expect(actionKeys).toContain(key);
  });

  it('stays within the app.rovo limits required alongside rovo:mcp', () => {
    const rovo = manifest.app.rovo;
    expect(rovo.tag.length).toBeLessThanOrEqual(8);
    expect(rovo.description.length).toBeLessThanOrEqual(100);
    expect(rovo.keywords.join('').length).toBeLessThanOrEqual(50);
    expect(manifest.modules['rovo:agent'][0].name.length).toBeLessThanOrEqual(30);
    expect(manifest.modules['rovo:mcp'][0].name.length).toBeLessThanOrEqual(30);
  });
});
