import "dotenv/config";
import { db } from "../db";
import {
  buildPostSearchText,
  computeContentHash,
  embedBatch,
} from "../utils/embedding-client";
import { ensureVectorIndex, upsertPostEmbedding } from "../utils/vector-db";

const BATCH_SIZE = 16;

async function main() {
  console.log("[backfill] Ensuring pgvector extension and HNSW index...");
  await ensureVectorIndex();

  const posts = await db.post.findMany({
    select: { id: true, title: true, content: true, tags: true },
    orderBy: { createdAt: "desc" },
  });

  const existingRows = await db.$queryRawUnsafe<
    Array<{ postId: string; contentHash: string }>
  >(`SELECT "postId", "contentHash" FROM "PostEmbedding";`);
  const existingHashes = new Map(existingRows.map((r) => [r.postId, r.contentHash]));

  const pending: Array<{ id: string; text: string; hash: string }> = [];
  for (const post of posts) {
    const text = buildPostSearchText(post);
    if (!text) continue;
    const hash = computeContentHash(text);
    if (existingHashes.get(post.id) === hash) continue;
    pending.push({ id: post.id, text, hash });
  }

  console.log(
    `[backfill] Total posts: ${posts.length}, needing embedding: ${pending.length}`
  );

  let processed = 0;
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const batch = pending.slice(i, i + BATCH_SIZE);
    const vectors = await embedBatch(batch.map((b) => b.text));
    if (!vectors) {
      console.error(
        `[backfill] Embedding service unavailable at batch ${i / BATCH_SIZE + 1}. Stopping.`
      );
      process.exitCode = 1;
      break;
    }

    for (let j = 0; j < batch.length; j++) {
      await upsertPostEmbedding(batch[j].id, vectors[j], batch[j].hash);
      processed++;
    }
    console.log(`[backfill] Progress: ${processed}/${pending.length}`);
  }

  console.log(`[backfill] Done. Synced ${processed} posts.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[backfill] Fatal error:", err);
  process.exit(1);
});
