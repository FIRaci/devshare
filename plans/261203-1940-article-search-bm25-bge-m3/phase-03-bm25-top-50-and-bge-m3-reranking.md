---
phase: 3
title: "BM25 Top-50 and BGE-M3 Reranking"
status: pending
priority: P1
effort: "6h"
dependencies: [1, 2]
---

# Phase 3: BM25 Top-50 and BGE-M3 Reranking

## Overview
Implement the two-stage search pipeline: BM25 lexical retrieval for the top 50 candidate articles, followed by `bge-m3` cosine similarity reranking from top to bottom.

## Requirements
- Functional:
  - Given query `q` (and optional `subreddit`, `tag` filters), compute BM25 scores over `Post` (`title` weighted 3x, `tags` weighted 2x, `content` weighted 1x) and select the top 50 `postId`s.
  - Embed `q` with `bge-m3`, compute cosine similarity (`1 - (embedding <=> $queryVec)`) in `pgvector` restricted to those 50 `postId`s, and sort descending (top to bottom).
  - Return full `Post` objects (matching existing `GET /posts` response shape) in reranked order.
- Non-functional:
  - End-to-end search latency < 300ms (warm cache/model).
  - If `bge-m3` service is unavailable or a candidate has no embedding yet, fall back to BM25 order.

## Architecture
- `reddit_backend/src/utils/bm25-search.ts`:
  - Tokenizes query and post fields (lowercased, punctuation-stripped, diacritic-safe for Vietnamese/English).
  - Maintains an in-memory BM25 index (`k1 = 1.5`, `b = 0.75`) refreshed on post create/edit/delete or periodic TTL, returning top 50 `{ postId, bm25Score }`.
- `reddit_backend/src/routes/posts.ts`:
  - When `q` is non-empty in `GET /posts`, invoke `searchPostsHybrid(q, { subreddit, tag })` instead of `ILIKE`.

## Related Code Files
- Create: `reddit_backend/src/utils/bm25-search.ts`
- Create: `reddit_backend/src/utils/hybrid-search.ts`
- Modify: `reddit_backend/src/routes/posts.ts`

## Implementation Steps
1. Implement `bm25-search.ts` with field-weighted BM25 (`title`, `tags`, `content`) and `getTop50Candidates(q, filters)`.
2. Implement `hybrid-search.ts` to:
   - Call `getTop50Candidates(q, filters)`.
   - Call `embedText(q)` via `embedding-client.ts`.
   - Call `scoreCandidatesByVector(queryVector, candidateIds)` via `vector-db.ts`.
   - Sort candidates by `bge-m3` cosine similarity descending (with BM25 fallback).
3. Wire `hybrid-search.ts` into `GET /posts` in `reddit_backend/src/routes/posts.ts` when `q` is present.

## Success Criteria
- [ ] `GET /posts?q=...` returns up to 50 results ordered by `bge-m3` semantic relevance from top to bottom.
- [ ] Subreddit and tag filters still apply accurately.
- [ ] Killing the embedding service degrades gracefully to BM25-only ordering without 500 errors.
