import { db } from "../db";

export interface VectorScore {
  postId: string;
  similarity: number;
}

/**
 * Computes exact cosine similarity between two numeric vectors.
 * Returns 0 if either vector is empty, mismatched in length, or zero-norm.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) return 0;
  return dot / denom;
}

/**
 * Verifies the PostEmbedding table is accessible.
 * Safe and extension-free (uses standard PostgreSQL Float[] storage).
 */
export async function ensureVectorIndex(): Promise<void> {
  await db.postEmbedding.count();
}

/**
 * Upserts a 1024-dim BGE-M3 embedding for a post.
 */
export async function upsertPostEmbedding(
  postId: string,
  vector: number[],
  contentHash: string
): Promise<void> {
  await db.postEmbedding.upsert({
    where: { postId },
    create: {
      postId,
      embedding: vector,
      contentHash,
    },
    update: {
      embedding: vector,
      contentHash,
    },
  });
}

/**
 * Computes cosine similarity between a query vector and the stored embeddings
 * of a specific list of candidate postIds, sorted descending.
 */
export async function scoreCandidatesByVector(
  queryVector: number[],
  candidateIds: string[]
): Promise<VectorScore[]> {
  if (candidateIds.length === 0 || queryVector.length === 0) return [];

  const rows = await db.postEmbedding.findMany({
    where: { postId: { in: candidateIds } },
    select: { postId: true, embedding: true },
  });

  const scores: VectorScore[] = [];
  for (const row of rows) {
    if (!row.embedding || row.embedding.length !== queryVector.length) continue;
    const similarity = cosineSimilarity(queryVector, row.embedding);
    if (Number.isFinite(similarity)) {
      scores.push({ postId: row.postId, similarity });
    }
  }

  scores.sort((a, b) => b.similarity - a.similarity);
  return scores;
}
