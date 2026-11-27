export interface IndexQuery {
  partition: Array<string | number>;
  limit: number;
  cursor?: string;
  newestFirst?: boolean;
}

export interface IndexPage<T> {
  items: Array<{ key: string; value: T }>;
  nextCursor?: string;
}

/**
 * The slice of Forge custom-entity storage the repositories use. Keeping it this
 * narrow lets the repositories run against an in-memory store in unit tests.
 */
export interface EntityStore<T> {
  get(key: string): Promise<T | undefined>;
  getMany(keys: string[]): Promise<Array<{ key: string; value: T }>>;
  /** Writes only if the key is free. Returns false when the key is already taken. */
  create(key: string, value: T): Promise<boolean>;
  put(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  queryIndex(index: string, query: IndexQuery): Promise<IndexPage<T>>;
}

export interface CounterStore {
  read(): Promise<number>;
  /** Raises the counter to at least `value`; never lowers it. */
  raiseTo(value: number): Promise<void>;
}
