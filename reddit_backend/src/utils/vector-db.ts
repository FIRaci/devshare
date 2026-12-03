import { db } from "../db";

export interface VectorScore {
  postId: string;
  similarity: number;
}

/**
 * Formats a numeric vector array into a pgvector literal string: '[0.1,0.2,...]'.
 */
function toPgVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

/**
 * Ensures the pgvector extension and HNSW cosine index exist.
 * Safe to call multiple times (idempotent).
 */
export async function ensureVectorIndex(): Promise<void> {
  await db.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
  await db.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS post_embedding_hnsw_idx
    ON "PostEmbedding"
    USING hnsw (embedding vector_cosine_ops);
  `);
}

/**
 * Upserts a 1024-dim BGE-M3 embedding for a post.
 */
export async function upsertPostEmbedding(
  postId: string,
  vector: number[],
  contentHash: string
): Promise<void> {
  const vecLiteral = toPgVectorLiteral(vector);
  await db.$executeRawUnsafe(
    `
    INSERT INTO "PostEmbedding" ("postId", "embedding", "contentHash", "updatedAt")
    VALUES ($1, $2::vector, $3, NOW())
    ON CONFLICT ("postId")
    DO UPDATE SET
      "embedding" = EXCLUDED."embedding",
      "contentHash" = EXCLUDED."contentHash",
      "updatedAt" = NOW();
    `,
    postId,
    vecLiteral,
    contentHash
  );
}

/**
 * Computes cosine similarity (1 - cosine_distance) between a query vector
 * and the stored embeddings of a specific list of candidate postIds.
 */
export async function scoreCandidatesByVector(
  queryVector: number[],
  candidateIds: string[]
): Promise<VectorScore[]> {
  if (candidateIds.length === 0) return [];

  const vecLiteral = toPgVectorLiteral(queryVector);
  const rows = await db.$queryRawUnsafe<Array<{ postId: string; similarity: number }>>(
    `
    SELECT
      "postId",
      1 - ("embedding" <=> $1::vector) AS similarity
    FROM "PostEmbedding"
    WHERE "postId" = ANY($2::text[])
    ORDER BY similarity DESC;
    `,
    vecLiteral,
    candidateIds
  );

  return rows.map((r) => ({
    postId: r.postId,
    similarity: Number(r.similarity),
  }));
}
