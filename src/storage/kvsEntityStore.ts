import { kvs, Sort } from '@forge/kvs';
import type { CounterStore, EntityStore, IndexPage, IndexQuery } from './entityStore';

const BATCH_GET_LIMIT = 25;

export function kvsEntityStore<T>(entityName: string): EntityStore<T> {
  const entity = kvs.entity<T>(entityName);

  return {
    get: (key) => entity.get(key),

    async getMany(keys) {
      const found: Array<{ key: string; value: T }> = [];
      for (let start = 0; start < keys.length; start += BATCH_GET_LIMIT) {
        const chunk = keys.slice(start, start + BATCH_GET_LIMIT).map((key) => ({ key, entityName }));
        const result = await kvs.batchGet<T>(chunk);
        if (result.failedKeys.length > 0) {
          throw new Error(`Couldn't read ${result.failedKeys.length} ${entityName} records.`);
        }
        found.push(...result.successfulKeys.map(({ key, value }) => ({ key, value })));
      }
      return found;
    },

    async create(key, value) {
      try {
        await entity.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
        return true;
      } catch (error) {
        // The conflict error code isn't documented, so confirm the key is taken before treating it as one.
        if ((await entity.get(key)) !== undefined) return false;
        throw error;
      }
    },

    put: (key, value) => entity.set(key, value),

    delete: (key) => entity.delete(key),

    async queryIndex(index, query: IndexQuery): Promise<IndexPage<T>> {
      let builder = entity
        .query()
        .index(index, query.partition.length > 0 ? { partition: query.partition } : undefined)
        .sort(query.newestFirst ? Sort.DESC : Sort.ASC)
        .limit(query.limit);
      if (query.cursor) builder = builder.cursor(query.cursor);
      const page = await builder.getMany();
      return {
        items: page.results.map(({ key, value }) => ({ key, value })),
        ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      };
    },
  };
}

export function kvsCounterStore(key: string): CounterStore {
  return {
    read: async () => (await kvs.get<number>(key)) ?? 0,
    async raiseTo(value) {
      const current = (await kvs.get<number>(key)) ?? 0;
      if (value > current) await kvs.set(key, value);
    },
  };
}
