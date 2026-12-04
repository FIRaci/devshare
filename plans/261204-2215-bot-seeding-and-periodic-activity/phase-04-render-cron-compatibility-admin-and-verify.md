---
phase: 4
title: "Render Wake-Up/Cron Integration, Admin Trigger & Verification"
status: completed
priority: P1
effort: "2h"
dependencies: [3]
---

# Phase 4: Render Wake-Up/Cron Integration, Admin Trigger & Verification

## Overview
Đảm bảo cơ chế chạy chu kỳ hoạt động tin cậy trên Render Free Plan (dù Render ngủ sau 15 phút idle), bổ sung endpoint bảo mật cho cron ngoài + bảng điều khiển Bot trong Admin Dashboard, và kiểm thử toàn diện trước khi push lên Git/Render.

## Requirements
- Functional:
  - **Public/Cron Endpoint (`POST /api/bots/tick`)**: Bảo vệ bằng `BOT_CRON_SECRET` header (`x-bot-secret`) hoặc query/Bearer, trả trạng thái đã chạy `postBot` / `engageBot` hay `skipped (not due yet)`. Nếu chưa set `BOT_CRON_SECRET` thì chỉ `ADMIN` mới gọi được (an toàn mặc định!).
  - **Admin Endpoints (`/api/admin/bots`)**:
    - `GET /api/admin/bots`: xem cấu hình, `enabled`, `postIntervalHours`, `engageIntervalMinutes`, `lastPostRunAt`, `lastEngageRunAt`, thống kê tổng bài/comment/vote của bot, danh sách bot personas.
    - `PATCH /api/admin/bots/config`: bật/tắt bot, chỉnh chu kỳ `postIntervalHours` / `engageIntervalMinutes` / `maxBotPosts`.
    - `POST /api/admin/bots/run`: chạy tay ngay lập tức (`post`, `engage`, hoặc `both`).
  - **Admin UI Tab (`Bots`)**: Thêm tab quản lý Bot gọn nhẹ trong `AdminDashboard.jsx` (bật/tắt, chỉnh chu kỳ, bấm "Chạy tạo bài ngay" / "Chạy comment & vote ngay").
  - **Optional GitHub Actions Free Cron (`.github/workflows/bot-cron.yml`)**: Workflow chạy mỗi 30 phút (hoặc 1 giờ) gọi `POST $DEVSHARE_API_URL/api/bots/tick` với `BOT_CRON_SECRET` — giúp Render Free service vẫn chạy đúng chu kỳ kể cả lúc không có người truy cập!
  - **Render Blueprint (`render.yaml`)**: Thêm env vars mặc định (`BOT_ENABLED=true`, `BOT_POST_INTERVAL_HOURS=24`, `BOT_ENGAGE_INTERVAL_MINUTES=30`, `BOT_CRON_SECRET` auto-generated).
- Non-functional:
  - Không làm hỏng auth, XSS/CSP headers, rate limiter hiện có (rate limit bỏ qua hoặc cấp hạn mức riêng hợp lệ cho secret cron).

## Architecture
- Có 2 lớp bảo đảm trên Render Free Plan:
  1. **Zero-setup (tự động sẵn):** Chỉ cần đẩy code lên Render; mỗi lần backend thức dậy hoặc có người truy cập, `startBotScheduler()` kiểm tra Postgres `BotSchedulerConfig` — nếu đã quá chu kỳ 24h (hoặc 30 phút) thì tự catch-up ngay, và tiếp tục chạy theo `setInterval` suốt thời gian server thức.
  2. **24/7 chính xác theo giờ (tùy chọn miễn phí 100%):** Bật GitHub Actions secret `BOT_CRON_SECRET` + `DEVSHARE_API_URL` để GitHub ping `/api/bots/tick` định kỳ dù 0 người online.

## Related Code Files
- Create: `reddit_backend/src/routes/bots.ts`
- Modify: `reddit_backend/src/routes/admin.ts`
- Modify: `reddit_backend/src/index.ts`
- Modify: `render.yaml`
- Create: `.github/workflows/devshare-bot-cron.yml`
- Create: `reddit_frontend/src/admin-bots-tab.jsx`
- Modify: `reddit_frontend/src/AdminDashboard.jsx`, `reddit_frontend/src/use-admin-dashboard.js`, `reddit_frontend/src/api.js`

## Implementation Steps
1. Tạo `reddit_backend/src/routes/bots.ts` (`POST /bots/tick` xác thực `x-bot-secret`) và thêm routes `/admin/bots` vào `admin.ts`, mount vào `index.ts`.
2. Thêm tab `Bots` trong `AdminDashboard.jsx` + `admin-bots-tab.jsx` để admin bật/tắt, chỉnh chu kỳ, và test chạy bot trực tiếp trên web.
3. Cập nhật `render.yaml` với env mặc định và tạo `.github/workflows/devshare-bot-cron.yml` (kèm điều kiện `if: secrets.DEVSHARE_API_URL != ''` để workflow không fail nếu người dùng chưa cấu hình secrets).
4. Kiểm thử end-to-end:
   - `bunx prisma db push --accept-data-loss && bun run src/seed.ts` (chạy lặp 2 lần kiểm tra idempotent + mô phỏng DB sạch).
   - Test unit/integration cho `runDailyPostCycle()` và `runEngageCycle()` (tạo bài, tạo UP/DOWN vote, tạo comment/reply, kiểm tra `/api/admin/bots` auth & `/api/bots/tick`).
   - Frontend tests (`notebook-parser.test.js`, `modal-editor.test.js`, `npm run build`).
   - Push lên `origin/main` để deploy lên Render.

## Success Criteria
- [ ] Admin Dashboard trên web xem được trạng thái bot, bật/tắt và chạy thử bot bằng 1 click.
- [ ] Workflow GitHub Actions an toàn (skip nhẹ nhàng nếu chưa cấu hình secrets, chạy đúng nếu đã set).
- [ ] Toàn bộ test backend, frontend build, và `prisma db push --accept-data-loss && bun run src/seed.ts` pass 100% trước khi push Render.

## Risk Assessment
- Nếu bật `BOT_CRON_SECRET` trong `render.yaml` bằng `generateValue: true`, giá trị secret tạo mới trên Render cần copy vào GitHub Secrets nếu dùng GitHub Actions cron -> tài liệu hóa rõ trong output sau khi implement.
