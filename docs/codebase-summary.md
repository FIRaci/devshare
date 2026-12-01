# TỔNG KẾT MÃ NGUỒN DỰ ÁN (CODEBASE SUMMARY - DEVSHARE v3.0)

> **Mô hình dự án:** Monorepo Fullstack (`reddit_backend` + `reddit_frontend` + `docs`)

---

## 1. BẢN ĐỒ THƯ MỤC HIỆN TẠI

```text
d:\Test3\
├── reddit_backend/                       # Backend API (Bun + ElysiaJS + Prisma 7)
│   ├── prisma/schema.prisma              # 14 Models (Social + Virtual Git) & 3 Enums
│   ├── public/uploads/                   # Lưu trữ tệp tải lên cục bộ (tối đa 50MB)
│   └── src/
│       ├── index.ts                      # Entrypoint Elysia, CORS, JWT, RateLimit, Dual-mount /api
│       ├── db.ts                         # Prisma Client, pg adapter, In-Memory LRU Cache
│       ├── auth-guard.ts                 # Middleware giải mã Bearer JWT -> { userId, userRole }
│       ├── rate-limiter.ts               # Giới hạn request chống spam
│       ├── url-validator.ts              # Chặn SSRF cho link preview
│       ├── seed.ts                       # Khởi tạo dữ liệu cộng đồng & bài viết mẫu
│       ├── __tests__/repo-utils.test.ts  # Unit test diff, tree builder, path sanitization
│       ├── utils/link-preview-helper.ts  # Bóc tách OpenGraph & oEmbed đa nền tảng
│       └── routes/
│           ├── auth.ts                   # Đăng ký, Đăng nhập, Profile & thống kê Repos
│           ├── posts.ts                  # Feed, Vote, Save, Join Gate, Repository linking
│           ├── comments.ts               # Comment đa cấp, Vote, Notification trigger
│           ├── subreddits.ts             # Communities, Join/Leave, Moderators, Settings
│           ├── repositories.ts           # Virtual Git REST API (/repos, /tree, /file, /commit, /star)
│           ├── repo-mutations.ts         # Logic transaction khởi tạo repo & tạo commit
│           ├── repo-query-helper.ts      # Kiểm tra quyền Private Repo & sanitize đường dẫn
│           ├── repo-diff-calculator.ts   # Thuật toán tính Additions/Deletions & Diff lines
│           ├── repo-tree-builder.ts      # Gom nhóm cây thư mục đệ quy theo đường dẫn
│           ├── notifications.ts          # Quản lý & đọc thông báo người dùng
│           ├── reports.ts                # Báo cáo nội dung vi phạm
│           └── upload.ts                 # Tải lên tệp đa phương tiện kèm CSP headers
│
├── reddit_frontend/                      # Frontend SPA (React 19 + Vite 8 + Framer Motion)
│   └── src/
│       ├── App.jsx, App.css              # Điều hướng trung tâm (Feed, Explore, Repos, Profile) & CSS Tokens
│       ├── AuthContext.jsx, AuthPage.jsx # Quản lý phiên JWT & Form Đăng nhập/Đăng ký
│       ├── api.js                        # Fetch wrapper + auto-logout khi 401
│       ├── ExploreCommunities.jsx        # Trang khám phá cộng đồng phong cách Discord
│       ├── sub-settings-modal.jsx        # Quản trị mô tả & Moderator cộng đồng
│       ├── create-community-modal.jsx    # Tạo mới cộng đồng
│       ├── CreatePostModal.jsx           # Modal 1060px soạn thảo bài viết (Editor / Split / Preview)
│       ├── use-create-post-form.js       # State hook & submit bài viết kèm repositoryId
│       ├── post-meta-selectors.jsx       # Chọn Cộng đồng & Đính kèm Repository
│       ├── post-modal-header.jsx         # Tab Editor / Split View / Full Preview
│       ├── post-modal-footer.jsx         # Thống kê từ, thời gian đọc, nút Publish
│       ├── post-modal-community-prompt.jsx # Nhắc tham gia cộng đồng trước khi đăng bài
│       ├── post-preview-card.jsx         # Bản xem trước trực tiếp bài viết
│       ├── post-attachment-section.jsx   # Quản lý đính kèm Ảnh, Video, File, Link
│       ├── notebook-editor.jsx           # Trình soạn thảo Notebook đa Cell + chuyển Raw Markdown
│       ├── notebook-view-tabs.jsx        # Thanh chuyển chế độ Notebook/Raw & đếm số Cell
│       ├── notebook-cell-item.jsx        # Cell Text/Code/Image kèm di chuyển & toolbar nội tại
│       ├── notebook-add-controls.jsx     # Nút chèn xen kẽ & thêm cell ở đáy
│       ├── notebook-image-cell.jsx       # Khối chèn ảnh giữa bài viết
│       ├── notebook-block-parser.js      # Bộ phân tách/biên dịch 2 chiều Markdown <-> Cells
│       ├── text-cell-toolbar.jsx         # Toolbar B/I/H2/Code/Quote/List/---/+Code cho từng Cell
│       ├── language-combobox.jsx         # Dropdown tìm kiếm 35+ ngôn ngữ theo 9 nhóm
│       ├── language-options.js           # Danh mục 35+ ngôn ngữ lập trình
│       ├── language-samples.js           # Code mẫu chuẩn thực tế cho 35+ ngôn ngữ
│       ├── language-icons.jsx, get-language-brand-icon.jsx # Logo SVG thương hiệu ngôn ngữ
│       ├── code-syntax-highlighter.jsx   # Bộ tô màu cú pháp có LRU Cache
│       ├── code-block-viewer.jsx         # Hiển thị Code Block kèm Wrap/Copy
│       ├── jupyter-notebook-renderer.jsx # Kết xuất khối In [x] / Out [x] & file .ipynb
│       ├── code-insert-modal.jsx         # Modal chèn snippet nhanh
│       ├── MarkdownRenderer.jsx          # Trình kết xuất Markdown chống XSS
│       ├── MediaRenderer.jsx, Lightbox.jsx # Lưới ảnh/video/oEmbed & Lightbox phóng to
│       ├── repo-list-view.jsx            # Danh sách & tìm kiếm Repositories
│       ├── create-repo-modal.jsx         # Modal tạo kho mã nguồn Public/Private
│       ├── repo-container-view.jsx       # Trang chi tiết Repo (Tab Code & Commits)
│       ├── use-repo-container.js         # State & API calls cho Repository Browser
│       ├── repo-header.jsx               # Breadcrumb u/owner/repo, Star, Share, Upload, Create file
│       ├── repo-file-tree.jsx            # Cây thư mục phân cấp & README preview
│       ├── repo-code-viewer.jsx          # Trình đọc mã nguồn tô màu cú pháp & Markdown Preview
│       ├── repo-file-editor-modal.jsx    # Tạo/Sửa/Upload file & Web Commit message
│       ├── repo-commit-history.jsx       # Lịch sử Commit kèm Hash SHA ngắn
│       ├── repo-commit-diff-viewer.jsx   # Trình xem Diff (+/- từng dòng)
│       ├── repo-post-badge.jsx           # Thẻ Repo gắn trong bài đăng Feed & Detail
│       ├── ProfilePage.jsx, profile-repos-tab.jsx # Trang cá nhân 4 tab (Posts/Repos/Comments/Saved)
│       ├── CommentComposer.jsx, action-modal.jsx, UserAvatar.jsx # Bình luận, thao tác Admin/Mod, Avatar
│       └── __tests__/                    # Unit tests Parser, Combobox, CSS & Repo UI
│
└── docs/                                 # Bộ tài liệu Markdown, LaTeX PDF & Slide PPTX
```
