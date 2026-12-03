---
phase: 1
title: "Vector DB & Schema Setup"
status: pending
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Vector DB & Schema Setup

## Overview
Enable `pgvector` in the existing PostgreSQL 15 Docker setup and add vector storage for `Post` embeddings in Prisma.

## Requirements
- Functional:
  - Replace `postgres:15-alpine` with `pgvector/pgvector:pg15` in `docker-compose.yml`.
  - Add `PostEmbedding` table (or `embedding Unsupported("vector(1024)")?` on `Post`) in `reddit_backend/prisma/schema.prisma`.
  - Create an HNSW or IVFFlat cosine index (`vector_cosine_ops`) for fast similarity lookups.
- Non-functional:
  - Zero data loss on existing `postgres_data` volume.
  - Prisma 7 (`@prisma/adapter-pg`) compatibility using `Unsupported("vector(1024)")` and raw SQL helpers.

## Architecture
- `Post` (1) ─── (0..1) `PostEmbedding` (`postId` PK/FK with `ON DELETE CASCADE`, `embedding vector(1024)`, `contentHash text`, `updatedAt timestamp`).
- Storing embeddings in a dedicated `PostEmbedding` table keeps `Post` queries fast and avoids Prisma `SELECT *` issues with `Unsupported` types.

## Related Code Files
- Modify: `docker-compose.yml`
- Modify: `reddit_backend/prisma/schema.prisma`
- Create: `reddit_backend/src/utils/vector-db.ts`

## Implementation Steps
1. Update `docker-compose.yml` image to `pgvector/pgvector:pg15` and restart the container.
2. Run `CREATE EXTENSION IF NOT EXISTS vector;` against `reddit_clone`.
3. Add `PostEmbedding` model to `reddit_backend/prisma/schema.prisma` and run `bunx prisma db push` + `bunx prisma generate`.
4. Add HNSW cosine index on `PostEmbedding(embedding vector_cosine_ops)` via SQL migration/init script.
5. Create `reddit_backend/src/utils/vector-db.ts` with typed helpers: `upsertPostEmbedding(postId, vector, contentHash)` and `scoreCandidatesByVector(queryVector, candidateIds)`.

## Success Criteria
- [ ] `SELECT * FROM pg_extension WHERE extname = 'vector';` returns 1 row.
- [ ] `PostEmbedding` table exists with `vector(1024)` column and HNSW index.
- [ ] `vector-db.ts` helpers successfully upsert and query dummy 1024-dim vectors.

## Risk Assessment
- **Risk:** `prisma db push` may warn or fail on `Unsupported("vector(1024)")` if `vector` extension is not enabled first.
  - **Signal:** `ERROR: type "vector" does not exist`.
  - **Response:** Ensure `CREATE EXTENSION IF NOT EXISTS vector;` runs before `prisma db push` (document in `README.md` / `package.json` script).
