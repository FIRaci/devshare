---
phase: 3
title: "Periodic Post Bot & Engagement Bot Scheduler"
status: completed
priority: P1
effort: "3h"
dependencies: [1, 2]
---

# Phase 3: Periodic Post Bot & Engagement Bot Scheduler

## Overview
Xây dựng bộ máy bot chạy theo chu kỳ với 2 luồng độc lập: (1) Daily Post Bot đăng bài mới hằng ngày theo chu kỳ, và (2) Engagement Bot chọn tài khoản bình luận, reply và upvote/downvote theo chu kỳ.

## Requirements
- Functional:
  - **Daily Post Bot (`runDailyPostCycle`)**:
    - Mặc định `postIntervalHours = 24` (có thể chỉnh 1–168h qua env `BOT_POST_INTERVAL_HOURS` hoặc Admin).
    - Chọn 1 bot author và 1 community phù hợp từ pool chủ đề luân phiên (`daily-post-pool.ts`, 30+ bài/series xoay vòng + biến thể tiêu đề theo ngày/phiên bản để không bao giờ trùng `title` ngay cả khi chạy nhiều tuần).
    - Tạo `Post` (normalize tags), gọi `invalidateCache("posts:")`, `invalidateCache("subs:all")`, `enqueuePostVectorSync(post.id)`, và gửi `POST_IN_SUBREDDIT` notification cho subscribers (trừ bot nếu muốn giữ nhẹ DB).
    - Chặn phình DB Free Postgres: dừng đăng tự động nếu tổng bài bot vượt `maxBotPosts` (mặc định `200`, configurable).
  - **Periodic Engagement Bot (`runEngageCycle`)**:
    - Mặc định `engageIntervalMinutes = 30` (configurable via `BOT_ENGAGE_INTERVAL_MINUTES`).
    - Mỗi chu kỳ:
      - Chọn `1–3` bot accounts thực hiện **vote UP hoặc DOWN** lên các bài mới nhất / ngẫu nhiên trong 30 bài gần đây (tôn trọng tỷ lệ bias của từng persona, ví dụ 78% UP / 22% DOWN; dùng transaction giống `posts.ts` và không tự spam cùng 1 vote liên tục).
      - Chọn `1` bot account đăng **1 comment hoặc reply** phù hợp với tags/category của bài viết (kiểm tra chưa từng comment cùng nội dung vào bài đó), tạo notification `COMMENT_ON_POST` / `REPLY_TO_COMMENT` cho tác giả bài viết (nhất là nếu tác giả là user thật!).
      - Với xác suất nhỏ (~30%), upvote/downvote thêm 1 comment hiện có trên bài đó.
- Non-functional:
  - Dùng khóa DB (`BotSchedulerConfig.lockedUntil`) + in-process mutex để tránh race condition.
  - Bắt trọn mọi lỗi để scheduler KHÔNG BAO GIỜ làm crash server Elysia chính.

## Architecture
- `bot-content-pool.ts`: Kho chủ đề đăng bài hàng ngày + kho comment kỹ thuật theo nhóm tag (`web`, `backend`, `ai`, `cloud`, `systems`, `general`) + phản hồi tranh luận cho reply.
- `bot-post-runner.ts`: Logic chọn bài chưa đăng, tạo post, invalidate cache & trigger BM25/vector sync.
- `bot-engage-runner.ts`: Logic chọn bài & tài khoản, tính weighted UP/DOWN vote, tạo comment/reply & comment vote.
- `bot-scheduler.ts`: Điều phối timer (`setInterval`), startup catch-up khi Render vừa bật dậy, kiểm tra `lastPostRunAt` / `lastEngageRunAt`.

## Related Code Files
- Create: `reddit_backend/src/bots/bot-content-pool.ts`
- Create: `reddit_backend/src/bots/bot-post-runner.ts`
- Create: `reddit_backend/src/bots/bot-engage-runner.ts`
- Create: `reddit_backend/src/bots/bot-scheduler.ts`
- Modify: `reddit_backend/src/index.ts` (khởi động scheduler sau `ensureDefaultSeed()`)

## Implementation Steps
1. Tạo `bot-content-pool.ts` chứa 30+ template bài viết hàng ngày (với placeholder linh hoạt như topic deep-dive, tip trong tuần, benchmark) và 50+ comment/reply phân loại theo chủ đề.
2. Tạo `bot-post-runner.ts` đảm bảo mỗi lần chạy chỉ tạo 1 bài mới, cập nhật `lastPostRunAt` & `totalBotPosts`.
3. Tạo `bot-engage-runner.ts` xử lý upvote/downvote (có trọng số UP/DOWN theo persona + điểm bài), comment mới hoặc reply vào comment gần nhất, cập nhật `lastEngageRunAt`, `totalBotComments`, `totalBotVotes`, và `invalidateCache("posts:")`.
4. Tạo `bot-scheduler.ts` với:
   - `startBotScheduler()` gọi ở `src/index.ts` (chạy catch-up sau 5s kể từ khi DB sẵn sàng + đặt `setInterval` mỗi 5 phút kiểm tra xem đã tới chu kỳ `postIntervalHours` hay `engageIntervalMinutes` chưa).
   - `triggerBotCycle(mode: "auto" | "post" | "engage" | "all", force = false)` dùng chung cho cả timer, wake-up catch-up, webhook cron và nút chạy tay của Admin.

## Success Criteria
- [ ] Test unit/integration chạy `triggerBotCycle("post", true)` tạo đúng 1 bài mới hiển thị trên `GET /posts`.
- [ ] Test chạy `triggerBotCycle("engage", true)` tạo đúng vote (UP hoặc DOWN) và comment/reply hợp lệ, `User.karma` được cập nhật đúng, `POST_UPVOTED` / `COMMENT_ON_POST` notification hoạt động nếu bài là của user thật.

## Risk Assessment
- Chạy quá nhanh làm notification table phình to trên Render Free DB -> chỉ gửi notification khi `targetAuthor.isBot === false` (hoặc giữ tối giản), và giới hạn `maxBotPosts` mặc định `200`.
