/** Search providers return identifiers only; PostgreSQL remains the authorization authority. */
export type SearchCandidate = {
  id: string;
  promptName: string;
  generation: string;
};
export type SearchDocument = {
  id: string;
  promptName: string;
  generation: string;
  vector: number[];
};
export interface SearchIndex {
  initialize(dimension: number): Promise<void>;
  upsert(document: SearchDocument): Promise<void>;
  delete(id: string): Promise<void>;
  search(vector: number[], limit: number): Promise<SearchCandidate[]>;
  close(): Promise<void>;
}
/** Merge ranks, not provider scores: scores have different meanings across backends. */
export function reciprocalRankFusion(
  lists: string[][],
  limit: number,
): string[] {
  const scores = new Map<string, number>();
  for (const list of lists) {
    const seen = new Set<string>();
    list.forEach((id, rank) => {
      if (!seen.has(id))
        scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + rank + 1));
      seen.add(id);
    });
  }
  return [...scores]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}
