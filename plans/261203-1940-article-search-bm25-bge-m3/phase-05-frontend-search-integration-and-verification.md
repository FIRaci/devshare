---
phase: 5
title: "Frontend Search Integration and Verification"
status: pending
priority: P2
effort: "4h"
dependencies: [3, 4]
---

# Phase 5: Frontend Search Integration and Verification

## Overview
Ensure `reddit_frontend` preserves the server's BM25 + BGE-M3 relevance order when searching and verify the entire pipeline end-to-end.

## Requirements
- Functional:
  - When a search query `q` is active, `reddit_frontend` displays results in the exact top-to-bottom order returned by `GET /posts?q=...` (do not override with client-side `new`/`top` sort).
  - Debounce search input (300ms) to avoid unnecessary embedding calls while typing.
- Non-functional:
  - Clear empty-state message when no results match.

## Related Code Files
- Inspect/Modify: `reddit_frontend/src/` (feed/search components calling `GET /posts`)

## Implementation Steps
1. Audit `reddit_frontend` search bar and feed fetching logic to ensure `q` is debounced and server ordering is preserved.
2. Add an optional subtle "Best match" / relevance indicator when `q` is active.
3. Run end-to-end verification:
   - Search with semantic/synonym queries (e.g., Vietnamese/English technical terms) and confirm relevant posts rank at the top.
   - Create a new post, search for it immediately by semantic meaning, and confirm it appears.
   - Edit a post's title/content and confirm search results reflect the updated content.

## Success Criteria
- [ ] Frontend search displays BM25 + BGE-M3 ranked results top-to-bottom.
- [ ] End-to-end test scenarios (existing posts, new post, edited post, fallback) pass.
