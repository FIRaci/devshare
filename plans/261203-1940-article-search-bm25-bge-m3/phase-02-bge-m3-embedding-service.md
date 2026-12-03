---
phase: 2
title: "BGE-M3 Embedding Service"
status: pending
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: BGE-M3 Embedding Service

## Overview
Set up a dedicated `BAAI/bge-m3` embedding service (1024-dim dense vectors) and a Bun client in `reddit_backend` with timeout and fallback handling.

## Requirements
- Functional:
  - Expose `POST /embed` accepting `{ texts: string[] }` and returning `{ embeddings: number[][] }` (L2-normalized 1024-dim vectors).
  - Support both single query embedding and batch document embedding (for backfill).
- Non-functional:
  - Request timeout <= 2000ms for single-query search; graceful fallback if service is down.
  - Configurable via `EMBEDDING_SERVICE_URL` env var (default `http://localhost:8001`).

## Architecture
- Lightweight Python FastAPI service (`embedding_service/app.py`) using `FlagEmbedding` (`BGEM3FlagModel('BAAI/bge-m3', use_fp16=True)`) or `sentence-transformers` / Dockerized HuggingFace TEI.
- `reddit_backend/src/utils/embedding-client.ts` wraps `fetch` with `AbortSignal.timeout`, batching, and error logging.

## Related Code Files
- Create: `embedding_service/app.py` (or `docker-compose.yml` service entry)
- Create: `embedding_service/requirements.txt`
- Create: `reddit_backend/src/utils/embedding-client.ts`

## Implementation Steps
1. Create `embedding_service/` with FastAPI + `FlagEmbedding` (`BAAI/bge-m3`) and `/health` + `/embed` endpoints.
2. Add optional `embedding` service definition to `docker-compose.yml` (or document local venv startup).
3. Implement `reddit_backend/src/utils/embedding-client.ts` with `embedText(text)` and `embedBatch(texts)`.
4. Add text-preparation helper `buildPostSearchText(post)` that combines `title`, `tags`, and plain text extracted from `content` (stripping markdown/code-cell JSON noise, truncating to ~8192 tokens).

## Success Criteria
- [ ] `POST http://localhost:8001/embed` returns 1024-dim normalized vectors for Vietnamese & English technical text.
- [ ] `embedding-client.ts` handles timeouts cleanly without crashing `reddit_backend`.
