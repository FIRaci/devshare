# THIẾT KẾ CƠ SỞ DỮ LIỆU TOÀN DIỆN (DATABASE DOCUMENTATION - DEVSHARE v3.0)

> **Hệ quản trị CSDL:** PostgreSQL 15/16 (`docker-compose.yml` port `5433` / Render Managed DB)  
> **ORM:** Prisma ORM `7.8.0` (`@prisma/client`, `@prisma/adapter-pg`)  
> **Schema gốc:** [schema.prisma](file:///d:/Test3/reddit_backend/prisma/schema.prisma)

---

## 1. TỔNG QUAN MÔ HÌNH DỮ LIỆU

CSDL DevShare gồm **14 Models** và **3 Enums** được chia thành hai nhóm liên kết chặt chẽ:
1. **Nhóm Cộng đồng & Mạng xã hội (9 models):** `User`, `Subreddit`, `Post`, `Comment`, `Vote`, `Report`, `Subscription`, `Notification`, `Bookmark`.
2. **Nhóm Virtual Git & Lưu trữ Mã nguồn (5 models):** `Repository`, `RepoBranch`, `RepoCommit`, `RepoFile`, `RepoStar`.

---

## 2. SƠ ĐỒ THỰC THỂ LIÊN KẾT (ERD)

```mermaid
erDiagram
    User ||--o{ Post : "authors"
    User ||--o{ Comment : "writes"
    User ||--o{ Vote : "casts"
    User ||--o{ Subscription : "joins"
    User ||--o{ Bookmark : "saves"
    User ||--o{ Repository : "owns"
    User ||--o{ RepoStar : "stars"

    Subreddit ||--o{ Post : "contains"
    Subreddit ||--o{ Subscription : "subscribers"

    Post ||--o{ Comment : "has"
    Post ||--o{ Vote : "votes"
    Post }o--o| Repository : "attaches"

    Repository ||--o{ RepoBranch : "branches"
    Repository ||--o{ RepoCommit : "commits"
    Repository ||--o{ RepoFile : "files"
    Repository ||--o{ RepoStar : "starredBy"
    RepoCommit ||--o{ RepoFile : "lastCommit"
```

---

## 3. TỪ ĐIỂN DỮ LIỆU NHÓM VIRTUAL GIT & MỞ RỘNG (MỚI TRONG v3.0)

### 3.1. Bảng `Repository`
| Trường | Kiểu | Ràng buộc / Ghi chú |
| :--- | :--- | :--- |
| `id` | `String` | Primary Key (`cuid()`) |
| `name` | `String` | Tên kho lưu trữ; Unique kết hợp `[ownerId, name]` |
| `description` | `String?` | Mô tả ngắn dự án |
| `isPrivate` | `Boolean` | Mặc định `false` (Public) |
| `stars` | `Int` | Tổng số lượt Star đồng bộ transaction |
| `forks` | `Int` | Số lượng fork dự phòng mở rộng |
| `ownerId` | `String` | FK -> `User.id` (`onDelete: Cascade`) |

### 3.2. Bảng `RepoBranch`, `RepoCommit`, `RepoFile`, `RepoStar`
- **`RepoBranch`**: `id`, `name` (mặc định `"main"`), `isDefault`, `repoId` (`@@unique([repoId, name])`).
- **`RepoCommit`**: `id`, `hash` (7 ký tự short SHA), `message`, `authorName`, `authorId`, `repoId`, `branchId`, `changes` (`Json` lưu mảng `{ path, type, additions, deletions, diffLines }`).
- **`RepoFile`**: `id`, `path` (ví dụ `"src/server.ts"`), `content`, `size`, `repoId`, `lastCommitId` (`@@unique([repoId, path])`).
- **`RepoStar`**: Khóa chính phức hợp `@@id([userId, repoId])` ngăn star trùng lặp.

### 3.3. Liên kết `Post` ↔ `Repository`
- Bảng `Post` bổ sung trường `repositoryId String?` (`onDelete: SetNull`), cho phép gắn trực tiếp một kho mã nguồn vào bài viết kỹ thuật mà không làm mất bài viết nếu repo bị xóa.

---

## 4. CHIẾN LƯỢC INDEXING & TOÀN VẸN DỮ LIỆU

- **Composite Primary / Unique Keys:** `[userId, postId]` (`Vote`, `Bookmark`), `[userId, commentId]` (`Vote`), `[userId, subredditId]` (`Subscription`), `[userId, repoId]` (`RepoStar`), `[ownerId, name]` (`Repository`), `[repoId, path]` (`RepoFile`).
- **Query Indexes:** `Post([subredditId, createdAt])`, `Post([createdAt])`, `Comment([postId, createdAt])`, `Notification([userId, isRead, createdAt])`, `RepoCommit([repoId, createdAt])`, `Repository([isPrivate, createdAt])`.
- **Giao dịch Nguyên tử (`db.$transaction`):** Áp dụng cho Vote Up/Down và Star/Unstar Repository để tránh sai lệch bộ đếm khi đồng thời nhiều yêu cầu gửi tới.
