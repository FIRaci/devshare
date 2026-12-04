---
phase: 1
title: "Schema Extension, Bot Personas & Safe Guardrails"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Schema Extension, Bot Personas & Safe Guardrails

## Overview
Bổ sung cờ phân biệt tài khoản bot (`isBot`), bảng lưu trạng thái chu kỳ bot (`BotSchedulerConfig`) trong Prisma PostgreSQL để trạng thái chạy không bị mất khi Render Free Service restart hoặc sleep.

## Requirements
- Functional:
  - Phân biệt rõ user thật vs bot (`User.isBot Boolean @default(false)`).
  - Lưu cấu hình & mốc thời gian chạy gần nhất trong DB (`BotSchedulerConfig`: `enabled`, `postIntervalHours`, `engageIntervalMinutes`, `maxBotPosts`, `lastPostRunAt`, `lastEngageRunAt`, `totalBotPosts`, `totalBotComments`, `totalBotVotes`, `lockedUntil` để chống chạy đúp khi concurrent wake-up).
- Non-functional:
  - Hoàn toàn tương thích `prisma db push --accept-data-loss` trên Render Postgres 16 và Docker Postgres 15.
  - Có `BOT_ENABLED` env override (mặc định bật `true`, có thể tắt nhanh trên Render env vars).

## Architecture
- `User.isBot`: ngoài feed & bình luận hiển thị bình thường như user thật (không gắn badge công khai); chỉ Admin Dashboard hiển thị badge `[BOT]` để quản lý và lọc.
- `BotSchedulerConfig` (singleton row `id = "default"`): hoạt động như distributed mutex nhẹ (`UPDATE ... WHERE id = 'default' AND (lockedUntil IS NULL OR lockedUntil < NOW())`) đảm bảo kể cả khi `seed.ts`, startup catch-up và webhook `/api/bots/tick` gọi gần nhau cũng chỉ chạy đúng 1 lần mỗi chu kỳ.

## Related Code Files
- Modify: `reddit_backend/prisma/schema.prisma`
- Create: `reddit_backend/src/bots/bot-personas.ts`
- Modify: `reddit_backend/src/routes/admin.ts` (hiển thị thêm trường `isBot` trong danh sách user)

## Implementation Steps
1. Thêm `isBot Boolean @default(false)` vào `model User` và thêm `model BotSchedulerConfig` vào `reddit_backend/prisma/schema.prisma`.
2. Tạo `reddit_backend/src/bots/bot-personas.ts` định nghĩa 8 tài khoản dev personas (màu avatar, bio, phong cách viết bài/comment/tỷ lệ UP vs DOWN vote khác nhau: ví dụ senior reviewer hay phản biện sẽ có tỷ lệ downvote/comment kỹ thuật cao hơn, cộng tác viên thân thiện hay upvote).
3. Viết helper `ensureBotPersonas()` idempotent dùng `upsert` / `findFirst` tương tự `bootstrap-seed.ts` (hash password một lần, không lỗi P2002 email/username).

## Success Criteria
- [ ] `bunx prisma db push` áp dụng `isBot` và `BotSchedulerConfig` sạch sẽ.
- [ ] `ensureBotPersonas()` tạo đủ 8 bot accounts idempotent khi gọi nhiều lần liên tiếp.

## Risk Assessment
- Trùng username/email với user người thật tự đăng ký -> đặt prefix/domain email dành riêng như `*@bots.devshare.local` và xử lý conflict an toàn bằng `findFirst({ OR: [...] })`.
