# NGUYÊN TẮC THIẾT KẾ GIAO DIỆN & HỆ THỐNG MÀU SẮC (DESIGN GUIDELINES - DEVSHARE)

> **Phiên bản:** 3.0.0  
> **Phông chữ:** `Plus Jakarta Sans` (UI) & `Fira Code` / `Consolas` (Code & Monospace)  
> **Nguồn chuẩn:** [App.css](file:///d:/Test3/reddit_frontend/src/App.css)

---

## 1. HỆ THỐNG MÀU SẮC & CHỦ ĐỀ (COLOR SYSTEM & THEMES)

DevShare hỗ trợ đồng bộ 2 chủ đề màu sắc (**Light Theme** và **Dark Theme**) thông qua bộ biến CSS (`:root` và `[data-theme="dark"]` gắn trên cả `html` và `body`), lưu trạng thái người dùng vào `localStorage` (`ds:theme`).

### 1.1. Bảng Biến Màu Cốt lõi (Core Palette)

| Tên Biến CSS | Light Mode | Dark Mode | Ý nghĩa & Ứng dụng UI |
| :--- | :---: | :---: | :--- |
| `--primary` | `#5C7CFA` | `#748FFC` | Màu thương hiệu chủ đạo (Periwinkle Blue), CTA buttons, Active tabs, Upvote |
| `--primary-h` | `#4C6EF5` | `#5C7CFA` | Trạng thái Hover của nút CTA chính |
| `--primary-soft` | `rgba(92,124,250,.1)` | `rgba(116,143,252,.12)` | Nền nhấn nhẹ cho badge, pill đang chọn, focus ring |
| `--bg` | `#F1F3F9` | `#0E1117` | Màu nền tổng thể toàn ứng dụng |
| `--surface` / `--surface-1` | `#FFFFFF` | `#161B27` | Nền thẻ bài viết, Sidebar, Modal, Popover tìm kiếm ngôn ngữ |
| `--surface-2` | `#F4F6FB` | `#1D2333` | Nền input tìm kiếm, thanh công cụ phụ, khung code header |
| `--surface-3` | `#EEF2F9` | `#252C40` | Tiêu đề Cell Notebook, thanh nhấn cấp độ 3 |
| `--surface-hover` | `#E8EEF8` | `#222A3D` | Nền item khi di chuột (Dropdown, File Tree row, Combobox item) |
| `--text` | `#1A1D23` | `#E8ECF4` | Văn bản chính, tiêu đề bài viết, mã nguồn |
| `--text-2` | `#737990` | `#9BA3AF` | Văn bản phụ, timestamp, tác giả, nhãn mô tả |
| `--text-3` | `#A0A6B8` | `#6B7280` | Văn bản mờ, số dòng code, separator |
| `--border` | `#E3E7F0` | `#2A3144` | Viền mảnh `1px` phân chia vùng rõ ràng không dùng bóng nặng |
| `--down-color` | `#F06595` | `#F783AC` | Màu nút Downvote khi kích hoạt |
| `--red` | `#FA5252` | `#FA5252` | Báo cáo vi phạm, nút Xóa, cảnh báo lỗi |

---

### 1.2. Hệ thống Màu Ngữ nghĩa theo Chức năng

1. **Notebook Block Cells (Trình soạn thảo bài viết):**
   - **Text Cell (`.notebook-cell-text`):** Viền trái `4px solid #10B981` (Emerald Green) — nhận diện vùng văn bản Markdown thông thường.
   - **Code Cell (`.notebook-cell-code`):** Viền trái `4px solid var(--primary)` (`#5C7CFA`) — đi kèm hộp biên cố định ```` ```lang ```` chống sửa nhầm cú pháp.
   - **Image Cell (`.notebook-cell-image`):** Viền trái `4px solid #8B5CF6` (Violet) — khối chèn ảnh trực quan giữa bài viết.
2. **GitHub Repository & Diff Viewer:**
   - Huy hiệu `Public`: nền `rgba(16,185,129,0.08)`, chữ `#10B981`.
   - Huy hiệu `Private`: nền `rgba(245,158,11,0.08)`, chữ `#F59E0B`.
   - Dòng **Addition (`+`)** trong Diff Viewer: nền `rgba(16,185,129,0.12)`, dấu `+` `#10B981`.
   - Dòng **Deletion (`-`)** trong Diff Viewer: nền `rgba(239,68,68,0.12)`, dấu `-` `#EF4444`.
3. **Discord-style Community Banners (`ExploreCommunities.jsx`):**
   - Áp dụng 7 bộ preset Gradient tự động theo chủ đề cộng đồng: Web (`#06b6d4 → #3b82f6`), TypeScript/JS (`#3b82f6 → #1d4ed8`), Python/AI (`#f59e0b → #3b82f6`), General (`#8b5cf6 → #ec4899`), DevOps (`#10b981 → #06b6d4`), Systems (`#f97316 → #ef4444`), Database (`#6366f1 → #4f46e5`).

---

## 2. NGUYÊN TẮC TYPOGRAPHY, LAYOUT & RESPONSIVE

1. **Typography:**
   - Giao diện: `'Plus Jakarta Sans', system-ui, sans-serif` (Google Fonts), trọng số từ `400` đến `800`.
   - Mã nguồn & Diff: `'Fira Code', 'Consolas', monospace`, cỡ chữ `12px–13px`, `line-height: 1.6`.
2. **Cấu trúc Lưới 2 Cột Tập trung (Focused 2-Column Layout):**
   - Thanh Navbar cố định trên cùng (`height: 56px`, `sticky`, `z-index: 200`).
   - **Sidebar Trái (`220px`):** Điều hướng `Home`, `Explore`, `Repositories`, và danh sách Communities (hỗ trợ thu gọn `leftCollapsed`).
   - **Vùng Nội dung Chính (`1fr`):** Mở rộng thoáng cho Feed bài viết, Explore Grid, Repository Tree/Diff, và Hồ sơ cá nhân.
   - **Modal Soạn thảo Bài viết (`.modal-wide`):** Chiều rộng `1060px` (`94vw`), chiều cao `92vh` hỗ trợ chế độ **Split View** 2 cột (`Editor` + `Live Preview`), khóa cuộn nền và giữ thanh cuộn riêng bên trong `.modal-body`.
3. **Trải nghiệm Mobile (`< 768px`):** Tự động thu gọn Sidebar thành Drawer trượt có lớp phủ `modal-backdrop`, sắp xếp lại thanh công cụ và lưới 1 cột cho Split View (`< 860px`).
