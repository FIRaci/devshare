# KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE - DEVSHARE v3.0)

> **Dự án:** DevShare Platform (Reddit Feed × Notebook Editor × GitHub Repositories)  
> **Kiến trúc:** Decoupled Client-Server Monorepo  
> **Phiên bản:** 3.0.0

---

## 1. MÔ HÌNH KIẾN TRÚC TỔNG THỂ (C4 CONTAINER DIAGRAM)

```mermaid
flowchart TD
    User["Lập trình viên / Moderator / Admin"]

    subgraph Frontend ["Frontend SPA (React 19 + Vite 8)"]
        UI["Feed, Discord Communities & Profile UI"]
        Editor["Notebook Block Editor (35+ Langs + Split Preview)"]
        GitUI["GitHub Repo Browser (Tree, Syntax Viewer, Diff)"]
        SWR["sessionStorage SWR Cache + AuthContext"]
    end

    subgraph Backend ["Backend API Gateway (Bun + ElysiaJS)"]
        Guard["Rate Limiter & JWT AuthGuard"]
        SocialAPI["Social Routes (/auth, /posts, /comments, /subreddits)"]
        GitAPI["Virtual Git Engine (/repos, /tree, /file, /commit, /commits)"]
        MediaAPI["Upload & SSRF-Safe Link Preview (/upload, oEmbed)"]
        MemCache["In-Memory Feed & Subreddit Cache"]
    end

    subgraph DB ["Persistence Tier (PostgreSQL 15 + Prisma ORM 7)"]
        SocialTables[("Users, Subreddits, Posts, Comments, Votes, Bookmarks, Notifications, Reports")]
        GitTables[("Repositories, RepoBranches, RepoCommits, RepoFiles, RepoStars")]
    end

    User -->|HTTPS / SPA Navigation| Frontend
    Frontend -->|REST API + Bearer JWT| Guard
    Guard --> SocialAPI
    Guard --> GitAPI
    Guard --> MediaAPI
    SocialAPI <--> MemCache
    SocialAPI --> SocialTables
    GitAPI --> GitTables
    SocialTables --- GitTables
```

---

## 2. DANH MỤC API BACKEND (8 ROUTE MODULES - PREFIX `/api`)

| Module File | Prefix | Các Endpoints Chính & Chức Năng |
| :--- | :--- | :--- |
| [auth.ts](file:///d:/Test3/reddit_backend/src/routes/auth.ts) | `/auth` | `POST /register`, `POST /login` (cấp JWT), `GET /me/:username` (kèm Posts, Comments, Repos count), `PATCH /me/:username` |
| [posts.ts](file:///d:/Test3/reddit_backend/src/routes/posts.ts) | `/posts` | `GET /` (sort `hot`/`new`/`top`, `order`, `q`, `subreddit`), `GET /saved`, `GET /:id`, `POST /` (kiểm tra Join Gate, đính kèm `repositoryId`), `PATCH /:id`, `DELETE /:id`, `POST /:id/vote`, `POST /:id/save`, `PATCH /:id/note` |
| [comments.ts](file:///d:/Test3/reddit_backend/src/routes/comments.ts) | `/comments` | `GET /post/:postId`, `POST /` (hỗ trợ `parentId` tạo reply & bắn Notification), `PATCH /:id`, `DELETE /:id`, `POST /:id/vote` |
| [subreddits.ts](file:///d:/Test3/reddit_backend/src/routes/subreddits.ts) | `/subreddits` | `GET /`, `GET /:name`, `GET /:name/members`, `GET /:name/moderators`, `POST /` (tạo cộng đồng), `PATCH /:name`, `POST /:name/join`, `POST /:name/moderators`, `DELETE /:name` |
| [repositories.ts](file:///d:/Test3/reddit_backend/src/routes/repositories.ts) | `/repos` | `GET /` (search, `owner`, `mine`), `POST /` (tạo repo + `main` + `Initial commit`), `GET /:owner/:repo`, `DELETE /:owner/:repo`, `POST /:owner/:repo/star`, `GET /:owner/:repo/tree`, `GET /:owner/:repo/file`, `POST /:owner/:repo/commit` (CREATE/UPDATE/DELETE + tính Diff), `GET /:owner/:repo/commits`, `GET /:owner/:repo/commits/:hash` |
| [notifications.ts](file:///d:/Test3/reddit_backend/src/routes/notifications.ts) | `/notifications` | `GET /` (danh sách thông báo), `POST /readAll` (đánh dấu đã đọc) |
| [reports.ts](file:///d:/Test3/reddit_backend/src/routes/reports.ts) | `/reports` | `POST /` (báo cáo bài viết/bình luận vi phạm), `GET /` (Admin xem danh sách báo cáo) |
| [upload.ts](file:///d:/Test3/reddit_backend/src/routes/upload.ts) | `/upload` | `POST /upload` (tải tệp tối đa 50MB: `image/*`, `video/*`, `application/pdf`, `text/plain`), `GET /uploads/:filename` (kèm CSP sandbox headers) |

---

## 3. LỚP BẢO MẬT & HIỆU NĂNG

1. **Xác thực & Phân quyền (`auth-guard.ts`):** Giải mã Bearer JWT ở mức global derive (`userId`, `userRole`), phân quyền chặt chẽ giữa Guest, Member, Moderator, Repo Owner và Admin.
2. **Bảo vệ Kho mã nguồn (`repo-query-helper.ts`):** Hàm `resolveRepoAccess` chặn truy cập trái phép vào kho `Private`; `sanitizeRepoFilePath` chặn tấn công Path Traversal (`..`, `.git/`).
3. **Chống SSRF & XSS (`url-validator.ts`, `MarkdownRenderer.jsx`, `MediaRenderer.jsx`):** Kiểm tra URL trước khi backend fetch metadata; render markdown không dùng `dangerouslySetInnerHTML`; cô lập iframe embed trong `sandbox="allow-scripts allow-presentation"`.
4. **Rate Limiting & Security Headers (`rate-limiter.ts`, `index.ts`):** Giới hạn tần suất theo IP (`429 Too Many Requests`) và thiết lập `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`.
