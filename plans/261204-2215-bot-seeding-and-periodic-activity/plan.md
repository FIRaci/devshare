---
title: "Bulk Seed Content & Periodic Bot Post/Comment/Vote Scheduler"
description: "Seed diverse communities, personas, 25+ rich developer articles/comments/votes, and run cyclic daily posting + periodic comment/upvote/downvote bots compatible with Render Free Plan."
status: completed
priority: P1
effort: "1d"
tags: [seed, bots, scheduler, cron, render, backend, admin]
blockedBy: []
blocks: []
created: 2026-12-04
---

# Bulk Seed Content & Periodic Bot Post/Comment/Vote Scheduler

## Overview

Mở rộng dữ liệu khởi tạo (`seed`) và xây dựng hệ thống bot chạy theo chu kỳ cho **DevShare**, tương thích hoàn toàn với **Render Free Plan** (`render.yaml`):
1. **Rich Bulk Seeding (Idempotent):** Seed 8+ tài khoản persona/bot thực tế, 8 cộng đồng phủ đủ mọi `category` (`general`, `web`, `backend`, `languages`, `ai`, `cloud`, `systems`, `career`), **25–30 bài viết kỹ thuật** (gồm cả Notebook code-cell, markdown, tags, mốc `createdAt` rải đều trong 14 ngày để tab `Hot`/`New`/`Top` phong phú ngay lập tức), kèm comment, reply lồng nhau và vote UP/DOWN ban đầu.
2. **Daily Post Bot (`postBot`):** Chạy theo chu kỳ `24h` (cấu hình qua DB/env) tự động chọn bot author + community phù hợp, sinh bài viết mới không trùng lặp từ kho chủ đề kỹ thuật (kèm code snippet chuẩn Notebook), đồng bộ BM25 + vector sync + notification cho subscribers. Ngoài feed hiển thị tự nhiên như user thật; chỉ hiển thị nhãn `[BOT]` trong Admin Dashboard.
3. **Periodic Engagement Bot (`engageBot`):** Chạy theo chu kỳ `30 phút` chọn tài khoản bot commenter/voter tương tác lên các bài viết gần đây: **upvote/downvote** (tỷ lệ có trọng số, không trùng `@@unique([userId, postId])`) và **comment / reply** đúng ngữ cảnh chủ đề + vote comment.
4. **Render Free Plan Compatibility:** Vì Render Free Web Service tự sleep sau 15 phút không có traffic và Render không có Free Cron, hệ thống dùng **DB-persisted schedule state + wake-up catch-up + secret-protected `/api/bots/tick` webhook** (có thể kích hoạt qua GitHub Actions cron miễn phí hoặc Render traffic wake-up) và bảo vệ dung lượng Postgres Free 1GB bằng giới hạn ngưỡng an toàn.

## Cross-Plan Dependencies

- Không block `261203-1940-article-search-bm25-bge-m3`; khi `postBot` tạo bài mới sẽ gọi `invalidateBm25Index()` và `enqueuePostVectorSync(postId)` sẵn có.

## Phases

| Phase | Name | Status | File |
|-------|------|--------|------|
| 1 | Schema Extension, Bot Personas & Safe Guardrails | Pending | [phase-01-schema-and-bot-personas.md](./phase-01-schema-and-bot-personas.md) |
| 2 | Rich Bulk Seed (Communities, 25+ Posts, Comments, Votes) | Pending | [phase-02-bulk-post-comment-vote-seeding.md](./phase-02-bulk-post-comment-vote-seeding.md) |
| 3 | Periodic Post Bot & Engagement Bot Scheduler | Pending | [phase-03-periodic-post-and-engage-scheduler.md](./phase-03-periodic-post-and-engage-scheduler.md) |
| 4 | Render Wake-Up/Cron Integration, Admin Trigger & Verification | Pending | [phase-04-render-cron-compatibility-admin-and-verify.md](./phase-04-render-cron-compatibility-admin-and-verify.md) |

## Success Criteria

- [ ] `bunx prisma db push --accept-data-loss && bun run src/seed.ts` chạy idempotent 100%, không tạo trùng dữ liệu khi Render restart nhiều lần.
- [ ] Sau khi seed có đủ >= 8 communities theo 8 categories, >= 25 bài viết đa dạng format (có code cells, tags), >= 40 comments/replies và >= 80 votes (UP & DOWN).
- [ ] `postBot` tạo bài mới theo chu kỳ cấu hình (mặc định 24h), không trùng tiêu đề, tự cập nhật BM25/vector & invalidate `"posts:"` cache.
- [ ] `engageBot` tự động upvote/downvote & comment/reply theo chu kỳ mà không vi phạm ràng buộc unique vote hay tạo notification spam quá mức.
- [ ] Hoạt động ổn định trên Render Free Plan kể cả khi service vừa wake-up từ sleep (catch-up qua `BotConfig` / `lastRunAt` trong PostgreSQL) và có endpoint `/api/bots/tick` bảo vệ bằng `BOT_CRON_SECRET` / `ADMIN` + mẫu GitHub Actions cron.
