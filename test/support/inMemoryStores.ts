import type { CounterStore, EntityStore, IndexQuery } from '../../src/storage/entityStore';

// Forge's documented key format; the in-memory store rejects anything Forge would.
const FORGE_KEY_PATTERN = /^(?!\s+$)[a-zA-Z0-9:._\s\-#]{1,500}$/;

function assertForgeKey(key: string): void {
  if (!FORGE_KEY_PATTERN.test(key)) throw new Error(`Invalid storage key: ${key}`);
}

interface IndexDefinition {
  name: string;
  partition: readonly string[];
  range: string;
}

/** Mirrors Forge custom-entity index behaviour closely enough for repository tests. */
export function inMemoryEntityStore<T extends object>(
  indexes: Record<string, IndexDefinition>,
): EntityStore<T> & { records: Map<string, T> } {
  const records = new Map<string, T>();
  const byName = new Map(Object.values(indexes).map((index) => [index.name, index]));

  return {
    records,
    get: async (key) => structuredClone(records.get(key)),
    getMany: async (keys) =>
      keys.flatMap((key) => {
        const value = records.get(key);
        return value === undefined ? [] : [{ key, value: structuredClone(value) }];
      }),
    async create(key, value) {
      assertForgeKey(key);
      if (records.has(key)) return false;
      records.set(key, structuredClone(value));
      return true;
    },
    put: async (key, value) => {
      assertForgeKey(key);
      records.set(key, structuredClone(value));
    },
    delete: async (key) => {
      records.delete(key);
    },
    async queryIndex(name, query: IndexQuery) {
      const index = byName.get(name);
      if (!index) throw new Error(`Unknown index ${name}`);
      const field = (value: T, attribute: string) => (value as Record<string, unknown>)[attribute];
      const matching = [...records.entries()]
        .filter(([, value]) => index.partition.every((attr, i) => field(value, attr) === query.partition[i]))
        .sort(([, a], [, b]) => {
          const left = field(a, index.range) as string | number;
          const right = field(b, index.range) as string | number;
          const order = left < right ? -1 : left > right ? 1 : 0;
          return query.newestFirst ? -order : order;
        });
      const start = query.cursor ? Number(query.cursor) : 0;
      const slice = matching.slice(start, start + query.limit);
      const end = start + slice.length;
      return {
        items: slice.map(([key, value]) => ({ key, value: structuredClone(value) })),
        ...(end < matching.length ? { nextCursor: String(end) } : {}),
      };
    },
  };
}

export function inMemoryCounterStore(initial = 0): CounterStore & { value: () => number } {
  let current = initial;
  return {
    value: () => current,
    read: async () => current,
    raiseTo: async (value) => {
      current = Math.max(current, value);
    },
  };
}
