# KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE - DEVSHARE v3.0)

> **Dự án:** DevShare Platform (Reddit Feed × Discord Communities × Notebook Editor)  
> **Kiến trúc:** Decoupled Client-Server Monorepo  
> **Phiên bản:** 3.1.0

---

## 1. MÔ HÌNH KIẾN TRÚC TỔNG THỂ (C4 CONTAINER DIAGRAM)

```mermaid
flowchart TD
    User["Lập trình viên / Moderator / Admin"]

    subgraph Frontend ["Frontend SPA (React 19 + Vite 8)"]
        UI["Feed, Discord Communities & Profile UI"]
        Editor["Notebook Block Editor (35+ Langs + Split Preview)"]
        SWR["sessionStorage SWR Cache + AuthContext"]
    end

    subgraph Backend ["Backend API Gateway (Bun + ElysiaJS)"]
        Guard["Rate Limiter & JWT AuthGuard"]
        SocialAPI["Social Routes (/auth, /posts, /comments, /subreddits)"]
        MediaAPI["Upload & SSRF-Safe Link Preview (/upload, oEmbed)"]
        MemCache["In-Memory Feed & Subreddit Cache"]
    end

    subgraph DB ["Persistence Tier (PostgreSQL 15 + Prisma ORM 7)"]
        SocialTables[("Users, Subreddits, Posts, Comments, Votes, Bookmarks, Notifications, Reports")]
    end

    User -->|HTTPS / SPA Navigation| Frontend
    Frontend -->|REST API + Bearer JWT| Guard
    Guard --> SocialAPI
    Guard --> MediaAPI
    SocialAPI <--> MemCache
    SocialAPI --> SocialTables
```

---

## 2. DANH MỤC API BACKEND (7 ROUTE MODULES - PREFIX `/api`)

| Module File | Prefix | Các Endpoints Chính & Chức Năng |
| :--- | :--- | :--- |
| [auth.ts](file:///d:/Test3/reddit_backend/src/routes/auth.ts) | `/auth` | `POST /register`, `POST /login` (cấp JWT), `GET /me/:username` (kèm Posts & Comments count), `PATCH /me/:username` |
| [posts.ts](file:///d:/Test3/reddit_backend/src/routes/posts.ts) | `/posts` | `GET /` (sort `hot`/`new`/`top`, `order`, `q`, `subreddit`), `GET /saved`, `GET /:id`, `POST /` (kiểm tra Join Gate & Link Preview), `PATCH /:id`, `DELETE /:id`, `POST /:id/vote`, `POST /:id/save`, `PATCH /:id/note` |
| [comments.ts](file:///d:/Test3/reddit_backend/src/routes/comments.ts) | `/comments` | `GET /post/:postId`, `POST /` (hỗ trợ `parentId` tạo reply & bắn Notification), `PATCH /:id`, `DELETE /:id`, `POST /:id/vote` |
| [subreddits.ts](file:///d:/Test3/reddit_backend/src/routes/subreddits.ts) | `/subreddits` | `GET /`, `GET /:name`, `GET /:name/members`, `GET /:name/moderators`, `POST /` (tạo cộng đồng), `PATCH /:name`, `POST /:name/join`, `POST /:name/moderators`, `DELETE /:name` |
| [notifications.ts](file:///d:/Test3/reddit_backend/src/routes/notifications.ts) | `/notifications` | `GET /` (danh sách thông báo), `POST /readAll` (đánh dấu đã đọc) |
| [reports.ts](file:///d:/Test3/reddit_backend/src/routes/reports.ts) | `/reports` | `POST /` (báo cáo bài viết/bình luận vi phạm), `GET /` (Admin xem danh sách báo cáo) |
| [admin.ts](file:///d:/Test3/reddit_backend/src/routes/admin.ts) | `/admin` | `GET /stats`, `GET/PATCH/DELETE /users`, `GET/PATCH/DELETE /reports`, `GET /subreddits` (chỉ `ADMIN`) |
| [upload.ts](file:///d:/Test3/reddit_backend/src/routes/upload.ts) | `/upload` | `POST /upload` (tải tệp tối đa 50MB: `image/*`, `video/*`, `application/pdf`, `text/plain`), `GET /uploads/:filename` (kèm CSP sandbox headers) |

---

## 3. LỚP BẢO MẬT & HIỆU NĂNG

1. **Xác thực & Phân quyền (`auth-guard.ts`):** Giải mã Bearer JWT ở mức global derive (`userId`, `userRole`), phân quyền chặt chẽ giữa Guest, Member, Moderator và Admin.
2. **Chống SSRF & XSS (`url-validator.ts`, `MarkdownRenderer.jsx`, `MediaRenderer.jsx`):** Kiểm tra URL trước khi backend fetch metadata; render markdown không dùng `dangerouslySetInnerHTML`; cô lập iframe embed trong `sandbox="allow-scripts allow-presentation"`.
3. **Rate Limiting & Security Headers (`rate-limiter.ts`, `index.ts`):** Giới hạn tần suất theo IP (`429 Too Many Requests`) và thiết lập `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`.
