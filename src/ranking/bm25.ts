export interface Bm25Options {
  k1?: number;
  b?: number;
}

export interface Bm25Index {
  /** Score of each document for the query, in the order the documents were given. */
  score(queryTokens: string[]): number[];
}

export function buildBm25(documents: string[][], options: Bm25Options = {}): Bm25Index {
  const k1 = options.k1 ?? 1.2;
  const b = options.b ?? 0.75;
  const count = documents.length;
  const averageLength = count === 0 ? 0 : documents.reduce((sum, doc) => sum + doc.length, 0) / count;

  const termFrequencies = documents.map((doc) => {
    const frequencies = new Map<string, number>();
    for (const token of doc) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    return frequencies;
  });

  const documentFrequency = new Map<string, number>();
  for (const frequencies of termFrequencies) {
    for (const token of frequencies.keys()) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  // The +1 inside the log keeps IDF positive for terms that appear in most documents.
  const idf = (token: string) => {
    const df = documentFrequency.get(token) ?? 0;
    return Math.log(1 + (count - df + 0.5) / (df + 0.5));
  };

  return {
    score(queryTokens) {
      const uniqueQuery = [...new Set(queryTokens)];
      return termFrequencies.map((frequencies, i) => {
        const length = documents[i]?.length ?? 0;
        const norm = averageLength === 0 ? 1 : 1 - b + b * (length / averageLength);
        let total = 0;
        for (const token of uniqueQuery) {
          const tf = frequencies.get(token) ?? 0;
          if (tf > 0) total += idf(token) * ((tf * (k1 + 1)) / (tf + k1 * norm));
        }
        return total;
      });
    },
  };
}
