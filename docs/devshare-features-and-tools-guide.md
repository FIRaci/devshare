# TÀI LIỆU ĐẦY ĐỦ: CÔNG CỤ, KIẾN TRÚC GIAO DIỆN & CHỨC NĂNG WEB DEVSHARE

> **Phiên bản hệ thống:** 3.0.0 (Reddit Feed × Jupyter Notebook Editor × GitHub Repositories)  
> **Cổng vận hành local:** Frontend `http://localhost:5173` | Backend API `http://localhost:3001` | PostgreSQL `localhost:5433`  
> **Mã nguồn:** [github.com/FIRaci/devshare](https://github.com/FIRaci/devshare)

---

## 1. BỘ CÔNG CỤ & CÔNG NGHỆ XÂY DỰNG WEB (TECH STACK & TOOLS)

DevShare được thiết kế theo kiến trúc **Monorepo tách biệt Frontend/Backend** nhằm đạt tốc độ phản hồi tối đa và trải nghiệm người dùng mượt mà:

### 1.1. Tầng Frontend (`reddit_frontend`)
| Công cụ / Thư viện | Phiên bản | Vai trò trong hệ thống |
| :--- | :---: | :--- |
| **React** | `19.2.6` | Xây dựng giao diện SPA theo mô hình Component module hóa (`React.memo`, Hooks, Context API). |
| **Vite** | `8.0.12` | Bundler thế hệ mới build cực nhanh (~468ms production) và HMR tức thời khi phát triển. |
| **Framer Motion** | `12.38.0` | Hiệu ứng chuyển cảnh Modal, Dropdown, Micro-interactions nút Upvote/Downvote và Feed. |
| **Lucide React** | `1.16.0` | Bộ icon vector đồng bộ toàn trang (Navigation, Toolbar, Repo Tree, Diff Actions). |
| **React Hot Toast** | `2.6.0` | Hệ thống thông báo trạng thái nhanh (Loading, Success, Error) góc dưới màn hình. |
| **Custom CSS Design Tokens** | CSS3 | Quản lý tập trung Light Theme & Dark Theme qua `data-theme="dark"` tại `App.css`. |
| **Custom Tokenizer & Parser** | Vanilla JS | Bộ `code-syntax-highlighter.jsx` (LRU Cache 1.200 dòng) & `notebook-block-parser.js`. |

### 1.2. Tầng Backend & Lưu trữ (`reddit_backend`)
| Công cụ / Thư viện | Phiên bản | Vai trò trong hệ thống |
| :--- | :---: | :--- |
| **Bun Runtime** | Latest | JavaScript/TypeScript runtime viết bằng Zig; tích hợp `Bun.password` và `Bun.write`. |
| **ElysiaJS** | Latest | Web Framework hiệu năng cao trên Bun, validate input bằng `TypeBox` (`t.Object`). |
| **@elysiajs/jwt** | `^1.4.2` | Cấp phát và xác thực JSON Web Token (`Bearer JWT`) qua middleware `authGuard`. |
| **@elysiajs/cors & static** | `^1.4.x` | Quản lý chính sách CORS và phục vụ tệp tĩnh (`/uploads/*`). |
| **Prisma ORM & pg adapter** | `7.8.0` | Ánh xạ dữ liệu an toàn kiểu (Type-Safe), quản lý transaction (`db.$transaction`). |
| **PostgreSQL (Docker)** | `15-alpine` | Cơ sở dữ liệu quan hệ chuẩn 3NF lưu trữ cả Mạng xã hội lẫn Virtual Git (`Repository`, `RepoCommit`, `RepoFile`). |

### 1.3. Công cụ Kiểm thử, Chất lượng mã nguồn & Vận hành
- **ESLint 10.3.0** (`eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`): Kiểm soát lỗi logic Hook và sạch mã nguồn.
- **Node Unit Tests & Bun Tests:** Kiểm thử parser Notebook (`notebook-parser.test.js`), Modal/Catalog (`modal-editor.test.js`), và Diff/Tree Git (`repo-utils.test.ts`).
- **Playwright:** Kiểm thử End-to-End (E2E) giao diện thực tế trên Chromium (scroll modal, combobox, repo commits & diff).
- **Concurrently & Docker Compose:** Khởi chạy đồng thời Postgres + Backend + Frontend chỉ bằng một lệnh (`run.bat` / `npm run dev`).

---

## 2. HỆ THỐNG GIAO DIỆN & MÀU SẮC (UI & COLOR SYSTEM)

Giao diện DevShare sử dụng phong cách **Modern Developer Minimalist** với phông chữ chính `Plus Jakarta Sans` và phông mã nguồn `Fira Code` / `Consolas`. Toàn bộ màu sắc điều khiển động qua CSS Custom Properties hỗ trợ chuyển đổi tức thì **Light Mode ⇄ Dark Mode** (`localStorage` + `data-theme`):

### 2.1. Bảng màu Chủ đạo (Core Palette Tokens)
| Token CSS | Light Mode | Dark Mode | Vai trò hiển thị |
| :--- | :---: | :---: | :--- |
| `--bg` | `#F1F3F9` | `#0E1117` | Nền tổng thể toàn trang |
| `--surface` / `--surface-1` | `#FFFFFF` | `#161B27` | Thẻ bài viết, Sidebar, Repo Card, Modal |
| `--surface-2` | `#F4F6FB` | `#1D2333` | Vùng input, thanh tìm kiếm, Code header |
| `--surface-3` | `#EEF2F9` | `#252C40` | Tiêu đề Cell Notebook, bề mặt nhấn nhẹ |
| `--surface-hover` | `#E8EEF8` | `#222A3D` | Hiệu ứng hover danh sách và menu |
| `--primary` | `#5C7CFA` | `#748FFC` | Màu thương hiệu Periwinkle Blue (CTA, Active Tab, Upvote) |
| `--down-color` | `#F06595` | `#F783AC` | Trạng thái Downvote |
| `--red` | `#FA5252` | `#FA5252` | Cảnh báo, Report, Xóa nội dung |
| `--text` / `--text-2` | `#1A1D23` / `#737990` | `#E8ECF4` / `#9BA3AF` | Chữ tiêu đề chính & chữ mô tả phụ |
| `--border` | `#E3E7F0` | `#2A3144` | Đường viền mảnh `1px` phân tách vùng rõ nét |

### 2.2. Màu Ngữ nghĩa cho Thành phần Chuyên sâu
- **Notebook Block Cells:** Viền trái mã hóa trực quan theo loại cell — **Text Cell** `#10B981` (Xanh ngọc), **Code Cell** `#5C7CFA` (Periwinkle Blue), **Image Cell** `#8B5CF6` (Tím Violet).
- **GitHub Diff Viewer:** Dòng thêm mới (`+`) nền xanh ngọc nhạt `rgba(16, 185, 129, 0.12)` chữ `#10B981`; dòng xóa bỏ (`-`) nền đỏ nhạt `rgba(239, 68, 68, 0.12)` chữ `#EF4444`.
- **Discord-style Communities:** Tự động phối màu Gradient cho từng cộng đồng công nghệ (`Web`: Cyan→Blue, `TypeScript/JS`: Blue→Deep Blue, `Python/AI`: Amber→Blue, `DevOps`: Emerald→Cyan, `Rust/Systems`: Orange→Red).

---

## 3. TỔNG HỢP TOÀN BỘ CHỨC NĂNG QUAN TRỌNG CỦA WEB

### 3.1. Bảng tin Kỹ thuật & Tương tác (Reddit-style Feed)
1. **Sắp xếp & Tìm kiếm Real-time:** Lọc feed theo **Hot**, **New**, **Top**, đảo chiều tăng/giảm (`sortDesc`), tìm kiếm tiêu đề & nội dung kết hợp `useDeferredValue`.
2. **Tối ưu Tải trang (Stale-While-Revalidate):** Cache bảng tin vào `sessionStorage` (`ds:posts`) giúp hiển thị nội dung tức thì trước khi đồng bộ ngầm với API.
3. **Upvote / Downvote (Optimistic UI):** Phản hồi điểm số tức thì trên giao diện và đồng bộ giao dịch (`db.$transaction`) ở PostgreSQL.
4. **Lưu bài viết (Bookmark) & Chia sẻ:** Lưu/bỏ lưu bài viết vào danh sách cá nhân trên Profile và sao chép link SPA (`#/post/:id`).
5. **Bình luận Đa cấp (Threaded Comments):** Hỗ trợ bình luận nhiều tầng (`parentId`), vote từng bình luận, sửa/xóa bình luận, và đính kèm ảnh/video/link ngay trong khung bình luận (`CommentComposer.jsx`).

### 3.2. Cộng đồng Phong cách Discord (`ExploreCommunities`)
1. **Trang Khám phá Cộng đồng (`/explore`):** Banner Hero kèm thanh tìm kiếm và bộ lọc danh mục (`All Communities`, `Web & Frontend`, `Languages`, `Cloud & DevOps`, `My Communities`).
2. **Thẻ Cộng đồng Trực quan:** Thiết kế dạng Card với Banner Gradient, Icon đặc trưng, số thành viên và bài viết.
3. **Cơ chế Tham gia Bắt buộc (Join Gate):** Người dùng chỉ được phép đăng bài vào cộng đồng đã **Join**; nếu chưa tham gia bất kỳ cộng đồng nào, hệ thống tự động điều hướng tới trang `Explore` để chọn cộng đồng.
4. **Quản trị Cộng đồng:** Chủ sở hữu/Admin có quyền cập nhật mô tả, chỉ định hoặc gỡ Moderator, và quản lý danh sách thành viên theo vai trò (`OWNER`, `MODERATOR`, `MEMBER`).

### 3.3. Trình soạn thảo Notebook đa Cell & 35+ Ngôn ngữ (`CreatePostModal` & `NotebookEditor`)
1. **Kiến trúc Soạn thảo dạng Cell (.ipynb-inspired):**
   - Chia bài viết thành các khối độc lập: **Text Cell** (Markdown bình thường), **Code Cell** (tự động khóa cặp dấu ```` ``` ```` ở biên để người dùng chỉ cần nhập code), và **Image Cell** (upload/URL ảnh + caption xen kẽ giữa bài viết).
   - Hỗ trợ **di chuyển lên/xuống**, **chèn cell xen giữa** (`+ Text`, `+ Code`, `+ Image`), và **chuyển đổi 2 chiều** với chế độ `Raw Markdown`.
2. **Toolbar Định dạng Ngay tại Từng Cell (`TextCellToolbar`):**
   - Tích hợp `B` (In đậm), `I` (In nghiêng), `H2` (Tiêu đề), `<>` (Inline code), `Quote`, `List`, `---`, và `+ Code` ngay trên đầu mỗi Text Cell — loại bỏ thao tác cuộn lên xuống thanh công cụ chung.
3. **Combobox Tìm kiếm 35+ Ngôn ngữ Lập trình (`LanguageCombobox`):**
   - Hỗ trợ tìm kiếm tức thời và lọc theo 9 nhóm (`Popular`, `Web & Frontend`, `Backend & APIs`, `Systems & Native`, `Mobile`, `Data & AI`, `DevOps & Shell`, `Web3`).
   - Nút **Example** nạp nhanh code mẫu chuẩn thực tế (FastAPI, TypeScript Generics, PostgreSQL CTE, Rust, Go Goroutines, Solidity, Dockerfile, v.v.).
4. **3 Chế độ Xem (Editor / Split View / Full Preview):**
   - Cho phép xem trước bài viết thực tế song song 2 cột (`1060px` wide modal) theo thời gian thực khi gõ, kèm bộ đếm từ và ước tính thời gian đọc (`wordCount`, `readTimeMin`).
5. **Trình kết xuất Code & Jupyter Notebook (`CodeBlockViewer` & `JupyterNotebookRenderer`):**
   - Hiển thị code có màu cú pháp, nút `Wrap` dòng, `Copy`, badge màu ngôn ngữ và khả năng giải mã cell `In [x]` / `Out [x]` hoặc JSON `.ipynb`.

### 3.4. Hệ thống Quản lý Mã nguồn & Commit chuẩn GitHub (`/repos` & `/u/:owner/:repo`)
1. **Virtual Git trong PostgreSQL:** Lưu trữ đầy đủ `Repository` (Public/Private), `RepoBranch` (`main`), `RepoCommit`, `RepoFile`, và `RepoStar`.
2. **Danh sách & Khám phá Kho lưu trữ (`RepoListView`):** Tìm kiếm theo tên/mô tả, lọc `All Repos` và `My Repos` (hiển thị cả repo Private của chính mình), nút `+ New repository`.
3. **Cây Thư mục Phân cấp (`RepoFileTree`):** Gom nhóm tự động thư mục (`src/`, `docs/`) và tệp tin, thanh đường dẫn Breadcrumb (`root / src`), hiển thị commit message + thời gian mới nhất của từng tệp, và tự động render `README.md`.
4. **Trình đọc Mã nguồn (`RepoCodeViewer`):** Tô màu cú pháp tự động theo phần mở rộng tệp (`.ts`, `.py`, `.sql`, `.rs`, `.go`, `.css`, `.html`, `.md`), đánh số dòng, nút `Copy`, và nút chuyển `Preview / Code` cho Markdown.
5. **Web Commit Trực tiếp (`RepoFileEditorModal`):**
   - Cho phép **Tạo file mới**, **Upload file text từ máy** (giới hạn 512KB), **Chỉnh sửa file trực tiếp**, hoặc **Xóa file** ngay trên web với form nhập `Commit message`.
   - Backend tự động kiểm tra quyền sở hữu, lọc chống Path Traversal (`sanitizeRepoFilePath`), sinh mã Hash commit 7 ký tự và lưu snapshot thay đổi.
6. **Lịch sử Commit & Visual Diff Viewer (`RepoCommitHistory` & `RepoCommitDiffViewer`):**
   - Xem dòng thời gian mọi commit kèm tác giả và mã Hash.
   - Xem chi tiết Diff từng dòng theo phong cách GitHub: thống kê `+additions` / `-deletions`, nền xanh cho dòng thêm (`+`), nền đỏ cho dòng xóa (`-`).
7. **Tích hợp Hai chiều giữa GitHub Repo và Bảng tin Reddit:**
   - Nút **Share to Feed** trong Repository mở nhanh trình đăng bài kèm repo được gắn sẵn.
   - Trong trình đăng bài (`PostMetaSelectors`), cho phép chọn gắn bất kỳ Repository nào vào bài viết; hiển thị thẻ `RepoPostBadge` có số Star và liên kết mở thẳng kho mã nguồn từ Feed, Chi tiết bài viết và Trang cá nhân.

### 3.5. Rich Media, Social Embed & Hồ sơ Người dùng
- **Upload Đa phương tiện (`/upload`):** Hỗ trợ Ảnh, Video, PDF, Text tối đa **50MB/tệp**, hiển thị dạng Lưới 1–4 ảnh kèm **Lightbox** phóng to toàn màn hình.
- **Bóc tách Link Preview Thông minh (`link-preview-helper.ts`):** Tự động trích xuất OpenGraph & oEmbed an toàn (`iframe sandbox`) cho **GitHub**, **YouTube**, **TikTok**, **Facebook**, **Instagram**, **X/Twitter**, **CodePen**, **StackBlitz**, **Figma**.
- **Hồ sơ Cá nhân (`ProfilePage`):** Tùy biến Username, Bio (hỗ trợ ảnh Markdown), Avatar Color/Image, Banner; quản lý 4 tab **Posts**, **Repositories**, **Comments**, và **Saved**.
- **Thông báo & Kiểm duyệt:** Tự động gửi thông báo khi có bài mới trong cộng đồng theo dõi, có người bình luận hoặc trả lời bình luận; hỗ trợ Báo cáo vi phạm (`Report`), Ghim ghi chú (`Community Note`) và phân quyền `USER / MODERATOR / ADMIN`.
