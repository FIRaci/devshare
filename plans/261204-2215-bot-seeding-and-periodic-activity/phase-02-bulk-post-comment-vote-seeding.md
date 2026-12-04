---
phase: 2
title: "Rich Bulk Seed (Communities, 25+ Posts, Comments, Votes)"
status: completed
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Rich Bulk Seed (Communities, 25+ Posts, Comments, Votes)

## Overview
Mở rộng kho dữ liệu seed ban đầu lên 8 communities chuẩn mọi category, 25–30 bài viết kỹ thuật chất lượng cao kèm tags, code blocks, comment thảo luận, reply lồng nhau và vote UP/DOWN ban đầu.

## Requirements
- Functional:
  - Seed đủ **8 communities** đại diện cho toàn bộ `VALID_COMMUNITY_CATEGORIES`: `announcements` (`general`), `webdev` (`web`), `typescript` (`languages`), `backend-api` (`backend`), `ai-ml` (`ai`), `devops-cloud` (`cloud`), `security-systems` (`systems`), `dev-career` (`career`).
  - Seed **25–30 bài viết** trải đều qua các community trên với:
    - Markdown notebook cells (` ```ts `, ` ```py `, ` ```bash `, ` ```sql `, ` ```rust `, ` ```go `, ...), tiêu đề rõ ràng, tags hợp lệ qua `normalizeTags()`.
    - Mốc `createdAt` lùi dần tự nhiên (từ 1 giờ trước đến 14 ngày trước) để sắp xếp `Hot` / `New` / `Top` trông thật ngay lần mở web đầu tiên.
  - Seed **40–60 comments & nested replies** thảo luận sát nội dung từng bài + **80–120 votes (gồm cả UP và DOWN)** để bài viết có điểm số thực tế (có bài hot nhiều upvote, có bài gây tranh luận có cả downvote).
- Non-functional:
  - Chạy nhanh (< 2–3 giây khi `bun run src/seed.ts`), hoàn toàn idempotent (nếu bài với `title + subredditId` đã tồn tại thì bỏ qua không nhân bản, chỉ bổ sung nếu DB chưa có).
  - Tách module dữ liệu seed ra file riêng (`reddit_backend/src/seeds/catalog-*.ts`) để giữ `bootstrap-seed.ts` dưới 200 dòng theo quy chuẩn dự án.

## Architecture
- `bootstrap-seed.ts` gọi lần lượt:
  1. `ensureAdminAndStarterConfig()` (tài khoản admin + `BotSchedulerConfig` mặc định)
  2. `ensureBotPersonas()`
  3. `seedRichCatalog()` (communities -> subscriptions -> posts -> comments/replies -> votes -> karma recalculation)

## Related Code Files
- Create: `reddit_backend/src/seeds/rich-communities-data.ts`
- Create: `reddit_backend/src/seeds/rich-posts-data.ts`
- Create: `reddit_backend/src/seeds/rich-engagement-data.ts`
- Create: `reddit_backend/src/seeds/seed-rich-catalog.ts`
- Modify: `reddit_backend/src/bootstrap-seed.ts`

## Implementation Steps
1. Tạo danh sách 8 communities chuẩn `VALID_COMMUNITY_CATEGORIES` + mô tả + tags mặc định trong `rich-communities-data.ts`.
2. Soạn 25–30 bài viết kỹ thuật thực tế (React 19, Bun/Elysia performance, PostgreSQL indexing, Docker multi-stage, LLM RAG/BM25+BGE-M3, Rust ownership, JWT/XSS security, System Design caching, Career review CV/Phỏng vấn, v.v.) trong `rich-posts-data.ts`.
3. Tạo comment templates & starter threads + phân phối vote UP/DOWN có kiểm soát trong `rich-engagement-data.ts` và hàm `seedRichCatalog()` trong `seed-rich-catalog.ts`.
4. Kết nối vào `bootstrap-seed.ts` và tính lại `karma` cho các user được vote.

## Success Criteria
- [ ] Chạy `bun run src/seed.ts` 2 lần liên tiếp tạo đúng 1 bản sao duy nhất của mọi bài viết, comment và vote.
- [ ] Giao diện Home, Explore Communities (đủ 8 category), Tags Directory và Sort Hot/New/Top hiển thị đầy đủ dữ liệu đẹp ngay lập tức.

## Risk Assessment
- `bootstrap-seed.ts` chạy mỗi lần backend boot trên Render -> giữ toàn bộ logic seed idempotent nhanh (dùng lookup `findMany` batch `title` thay vì N+1 query từng bài/từng vote nếu đã seed rồi).
