# THIẾT KẾ CƠ SỞ DỮ LIỆU TOÀN DIỆN (DATABASE DOCUMENTATION - DEVSHARE v3.0)

> **Hệ quản trị CSDL:** PostgreSQL 15/16 (`docker-compose.yml` port `5433` / Render Managed DB)  
> **ORM:** Prisma ORM `7.8.0` (`@prisma/client`, `@prisma/adapter-pg`)  
> **Schema gốc:** [schema.prisma](file:///d:/Test3/reddit_backend/prisma/schema.prisma)

---

## 1. TỔNG QUAN MÔ HÌNH DỮ LIỆU

CSDL DevShare gồm **9 Models** và **3 Enums** phục vụ hệ thống cộng đồng, bài viết kỹ thuật và tương tác xã hội:
- `User`, `Subreddit`, `Post`, `Comment`, `Vote`, `Report`, `Subscription`, `Notification`, `Bookmark`.

---

## 2. SƠ ĐỒ THỰC THỂ LIÊN KẾT (ERD)

```mermaid
erDiagram
    User ||--o{ Post : "authors"
    User ||--o{ Comment : "writes"
    User ||--o{ Vote : "casts"
    User ||--o{ Subscription : "joins"
    User ||--o{ Bookmark : "saves"
    User ||--o{ Notification : "receives"
    User ||--o{ Report : "submits"

    Subreddit ||--o{ Post : "contains"
    Subreddit ||--o{ Subscription : "subscribers"

    Post ||--o{ Comment : "has"
    Post ||--o{ Vote : "votes"
    Post ||--o{ Bookmark : "bookmarked"
    Comment ||--o{ Comment : "replies"
```

---

## 3. TỪ ĐIỂN DỮ LIỆU CÁC BẢNG CỐT LÕI

- **`User`**: `id`, `username`, `email`, `passwordHash`, `bio`, `avatarUrl`, `avatarColor`, `bannerUrl`, `role` (`USER | ADMIN`), `karma`.
- **`Subreddit`**: `id`, `name`, `description`, `creatorId`, quan hệ `moderators` và `subscribers`.
- **`Post`**: `id`, `title`, `content` (Markdown / Notebook Cells), `attachments` (`Json` cho `IMAGE`/`VIDEO`/`FILE`/`LINK`), `linkPreview` (`Json`), `communityNote`, FK `authorId` & `subredditId`.
- **`Comment`**: `id`, `content`, `attachments` (`Json`), `parentId` tự tham chiếu hỗ trợ thảo luận đa tầng.
- **`Notification`**: `type` (`POST_IN_SUBREDDIT | COMMENT_ON_POST | REPLY_TO_COMMENT`), `isRead`, `userId`, `actorId`, `postId`.
- **`Report`**: `id`, `reason`, `status` (`PENDING | RESOLVED | DISMISSED`), `postId`, `commentId`, `reporterId`.

---

## 4. CHIẾN LƯỢC INDEXING & TOÀN VẸN DỮ LIỆU

- **Composite Primary / Unique Keys:** `[userId, postId]` (`Vote`, `Bookmark`), `[userId, commentId]` (`Vote`), `[userId, subredditId]` (`Subscription`).
- **Query Indexes:** `Post([subredditId, createdAt])`, `Post([createdAt])`, `Post([authorId])`, `Comment([postId, createdAt])`, `Notification([userId, isRead, createdAt])`.
- **Giao dịch Nguyên tử (`db.$transaction`):** Áp dụng cho Vote Up/Down và cập nhật Karma tác giả nhằm tránh sai lệch bộ đếm khi đồng thời nhiều yêu cầu gửi tới.
