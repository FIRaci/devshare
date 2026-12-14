import { getTop50Bm25Candidates } from "./bm25-search";
import { embedText } from "./embedding-client";
import { searchRemote } from "./search-client";
import { scoreCandidatesByVector } from "./vector-db";

export interface HybridSearchResult {
  postId: string;
  bm25Score: number;
  vectorSimilarity: number | null;
}

/**
 * Two-stage hybrid search:
 * 1. BM25 retrieves top 50 candidates.
 * 2. BGE-M3 embeds the query and reranks the top 50 by cosine similarity (top-to-bottom).
 *    Falls back to BM25 order if the embedding service is unavailable.
 */
export async function searchPostIdsHybrid(
  query: string,
  filters?: { subreddit?: string; tag?: string; visiblePrivateSubIds?: Set<string>; includeAllPrivate?: boolean }
): Promise<HybridSearchResult[]> {
  const remoteResults = await searchRemote(query, filters);
  if (remoteResults !== null) {
    return remoteResults;
  }

  const candidates = await getTop50Bm25Candidates(query, filters);
  if (candidates.length === 0) return [];

  const queryVector = await embedText(query);
  if (!queryVector) {
    return candidates.map((c) => ({
      postId: c.postId,
      bm25Score: c.bm25Score,
      vectorSimilarity: null,
    }));
  }

  let vectorScores: Map<string, number>;
  try {
    const rows = await scoreCandidatesByVector(
      queryVector,
      candidates.map((c) => c.postId)
    );
    vectorScores = new Map(rows.map((r) => [r.postId, r.similarity]));
  } catch (err) {
    console.warn("[hybrid-search] Vector scoring failed, falling back to BM25:", (err as Error).message);
    return candidates.map((c) => ({
      postId: c.postId,
      bm25Score: c.bm25Score,
      vectorSimilarity: null,
    }));
  }

  const merged: HybridSearchResult[] = candidates.map((c) => ({
    postId: c.postId,
    bm25Score: c.bm25Score,
    vectorSimilarity: vectorScores.get(c.postId) ?? null,
  }));

  merged.sort((a, b) => {
    if (a.vectorSimilarity !== null && b.vectorSimilarity !== null) {
      return b.vectorSimilarity - a.vectorSimilarity;
    }
    if (a.vectorSimilarity !== null) return -1;
    if (b.vectorSimilarity !== null) return 1;
    return b.bm25Score - a.bm25Score;
  });

  return merged;
}
