import { getTop50Bm25Candidates } from "./bm25-search";
import { embedText, isEmbeddingConfigured } from "./embedding-client";
import { searchFullText } from "./pg-fulltext-search";
import { scoreCandidatesByVector } from "./vector-db";

export interface HybridSearchResult {
  postId: string;
  bm25Score: number;
  vectorSimilarity: number | null;
}

/**
 * Search pipeline:
 * 1. Postgres full-text (accent-insensitive, prefix, typo-tolerant) retrieves the top 50;
 *    falls back to the in-memory BM25 index if the extensions are unavailable.
 * 2. Only when an embedding provider is configured (CF_* or EMBEDDING_SERVICE_URL), BGE-M3
 *    reranks the candidates by cosine similarity. Otherwise the text-search order is final.
 */
export async function searchPostIdsHybrid(
  query: string,
  filters?: { subreddit?: string; tag?: string; visiblePrivateSubIds?: Set<string>; includeAllPrivate?: boolean }
): Promise<HybridSearchResult[]> {
  const fts = await searchFullText(query, filters);
  const candidates = fts
    ? fts.map((c) => ({ postId: c.postId, bm25Score: c.score }))
    : await getTop50Bm25Candidates(query, filters);
  if (candidates.length === 0) return [];
  if (!isEmbeddingConfigured()) {
    return candidates.map((c) => ({ postId: c.postId, bm25Score: c.bm25Score, vectorSimilarity: null }));
  }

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
