---
phase: 4
title: "Backfill and Real-Time Vector Sync"
status: pending
priority: P1
effort: "4h"
dependencies: [1, 2]
---

# Phase 4: Backfill and Real-Time Vector Sync

## Overview
Populate `PostEmbedding` for all existing articles via a resumable backfill script and sync vectors automatically whenever a post is created or edited.

## Requirements
- Functional:
  - Backfill script processes all existing `Post` rows in batches (e.g., 16-32 posts/batch), skipping posts whose `contentHash` is already up to date.
  - `POST /posts` triggers vector generation + upsert for the newly created post.
  - `PATCH /posts/:id` triggers vector regeneration + upsert when `title`, `content`, or `tags` change.
  - `DELETE /posts/:id` cascades deletion via FK (`ON DELETE CASCADE`) and invalidates the in-memory BM25 index.
- Non-functional:
  - Post create/edit HTTP responses must not fail or block if the embedding service is slow/down (fire-and-forget async queue with retry/logging).

## Architecture
- `reddit_backend/src/scripts/backfill-embeddings.ts`: CLI script (`bun run src/scripts/backfill-embeddings.ts`) with progress logging and idempotency via `contentHash` (SHA-256 of `buildPostSearchText(post)`).
- `reddit_backend/src/utils/vector-sync.ts`: `enqueuePostVectorSync(post)` runs asynchronously after `POST /posts` and `PATCH /posts/:id`, updates `PostEmbedding`, and updates the in-memory BM25 index.

## Related Code Files
- Create: `reddit_backend/src/scripts/backfill-embeddings.ts`
- Create: `reddit_backend/src/utils/vector-sync.ts`
- Modify: `reddit_backend/src/routes/posts.ts`
- Modify: `reddit_backend/package.json` (add `"backfill:embeddings"` script)

## Implementation Steps
1. Create `vector-sync.ts` with `syncPostVector(postId)` and `enqueuePostVectorSync(postId)` (non-blocking).
2. Hook `enqueuePostVectorSync(post.id)` + BM25 index update into `POST /posts` and `PATCH /posts/:id` in `reddit_backend/src/routes/posts.ts`.
3. Create `backfill-embeddings.ts` to batch-fetch posts missing embeddings or with stale `contentHash`, call `embedBatch`, and upsert into `PostEmbedding`.
4. Run backfill against local/seeded database and verify 100% coverage.

## Success Criteria
- [ ] All existing posts have a non-null `PostEmbedding` row.
- [ ] Creating a new post via `POST /posts` creates its `PostEmbedding` row within seconds.
- [ ] Editing a post via `PATCH /posts/:id` updates its `PostEmbedding` row and `contentHash`.
