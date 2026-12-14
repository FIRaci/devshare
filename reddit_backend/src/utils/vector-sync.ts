import { db } from "../db";
import { invalidateBm25Index } from "./bm25-search";
import {
  buildPostSearchText,
  computeContentHash,
  embedText,
} from "./embedding-client";
import { indexRemotePost, isRemoteSearchEnabled } from "./search-client";
import { upsertPostEmbedding } from "./vector-db";

/**
 * Generates and stores the BGE-M3 embedding for a single post,
 * and syncs to the standalone Search Server if SEARCH_SERVICE_URL is configured.
 */
export async function syncPostVector(postId: string): Promise<boolean> {
  const post = await db.post.findUnique({
    where: { id: postId },
    select: {
      id: true,
      title: true,
      content: true,
      tags: true,
      subreddit: { select: { name: true } },
    },
  });

  if (!post) return false;

  if (isRemoteSearchEnabled()) {
    await indexRemotePost({
      postId: post.id,
      title: post.title,
      content: post.content,
      tags: post.tags || [],
      subredditName: post.subreddit.name,
    });
  }

  const text = buildPostSearchText(post);
  if (!text) return false;

  const contentHash = computeContentHash(text);
  const vector = await embedText(text);
  if (!vector) return false;

  await upsertPostEmbedding(post.id, vector, contentHash);
  return true;
}

/**
 * Fire-and-forget vector sync + BM25 index invalidation for post create/edit.
 * Never throws or blocks the HTTP response.
 */
export function enqueuePostVectorSync(postId: string): void {
  invalidateBm25Index();
  void syncPostVector(postId).catch((err) => {
    console.warn(`[vector-sync] Failed to sync post ${postId}:`, (err as Error).message);
  });
}
