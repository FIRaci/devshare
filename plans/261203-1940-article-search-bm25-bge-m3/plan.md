---
title: "Article Search BM25 BGE-M3"
description: "Integrate hybrid article search using BM25 top-50 retrieval and BGE-M3 semantic reranking, backed by pgvector with backfill and real-time sync on post create/edit."
status: pending
priority: P1
effort: "3d"
tags: [search, bm25, bge-m3, pgvector, backend, frontend]
created: 2026-12-03
---

# Article Search BM25 BGE-M3

## Overview

Integrate a two-stage hybrid article search pipeline into **DevShare**:
1. **Stage 1 (Lexical Retrieval — BM25):** Retrieve the top 50 candidate `Post` records matching the user query across `title`, `content` (including parsed `.ipynb` notebook text), and `tags`.
2. **Stage 2 (Semantic Reranking — BGE-M3):** Encode the query with `BAAI/bge-m3` (1024-dim dense vector), compute cosine similarity against the pre-computed `Post` vectors stored in PostgreSQL (`pgvector`), and return articles ranked from highest to lowest relevance.
3. **Vector Sync:** Backfill all existing articles and automatically generate/update vectors whenever an article is created (`POST /posts`) or edited (`PATCH /posts/:id`).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Enable `pgvector` in PostgreSQL 15 and store 1024-dim `bge-m3` embeddings for `Post` | P1 |
| 2 | Run a `BAAI/bge-m3` embedding service accessible by `reddit_backend` | P1 |
| 3 | Implement BM25 top-50 retrieval + `bge-m3` cosine reranking in `GET /posts` | P1 |
| 4 | Backfill existing posts and sync vectors on post create/edit | P1 |
| 5 | Integrate search UI feedback and verify end-to-end relevance & latency | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Vector DB & Schema Setup](./phase-01-start.md) | Pending |
| 2 | [Phase 2: BGE-M3 Embedding Service](./phase-02-bge-m3-embedding-service.md) | Pending |
| 3 | [Phase 3: BM25 Top-50 and BGE-M3 Reranking](./phase-03-bm25-top-50-and-bge-m3-reranking.md) | Pending |
| 4 | [Phase 4: Backfill and Real-Time Vector Sync](./phase-04-backfill-and-real-time-vector-sync.md) | Pending |
| 5 | [Phase 5: Frontend Search Integration and Verification](./phase-05-frontend-search-integration-and-verification.md) | Pending |

## Success Criteria

- [ ] `pgvector` extension enabled and `PostEmbedding` (or `embedding vector(1024)`) migrated without breaking existing Prisma models.
- [ ] `BAAI/bge-m3` service returns 1024-dim normalized embeddings for queries and articles.
- [ ] `GET /posts?q=...` retrieves top 50 BM25 candidates, reranks with `bge-m3` cosine similarity, and returns results ordered top-to-bottom.
- [ ] Existing posts are backfilled; creating or editing a post updates its vector asynchronously without blocking the HTTP response.
- [ ] Graceful fallback to BM25-only (or existing `ILIKE`) if the embedding service is temporarily unavailable.

<!-- slug: article-search-bm25-bge-m3 -->
