# TỔNG QUAN DỰ ÁN & PRODUCT DEFINITION REPORT (PDR - DEVSHARE)

> **Tên dự án:** DevShare  
> **Phiên bản:** 3.1.0  
> **Khẩu hiệu:** Your community hub for developers — Where Discussions Meet Technical Writing.  
> **Định vị sản phẩm:** Nền tảng tích hợp giữa **Bảng tin Cộng đồng (Reddit)**, **Khám phá Chủ đề (Discord)** và **Trình soạn thảo kỹ thuật đa Cell (Jupyter Notebook 35+ ngôn ngữ)**.

---

## 1. TẦM NHÌN SẢN PHẨM & GIÁ TRỊ CỐT LÕI

**DevShare** giải quyết sự phân mảnh công cụ của lập trình viên khi chuyển đổi qua lại giữa diễn đàn thảo luận (Reddit/StackOverflow) và công cụ viết blog kỹ thuật nhiều mã nguồn (Dev.to/Jupyter Notebook):

1. **Thảo luận Cộng đồng Tốc độ cao:** Cộng đồng chuyên đề theo mô hình Subreddits (`d/:name`) thiết kế theo phong cách trực quan của Discord kèm cơ chế Join Gate bảo vệ chất lượng thảo luận.
2. **Soạn thảo Kỹ thuật Chuẩn Notebook:** Kết hợp văn bản Markdown, 35+ ngôn ngữ lập trình có boilerplate mẫu và chèn ảnh xen kẽ trực tiếp thành từng block độc lập, xem trước song song thời gian thực và kết xuất tệp `.ipynb`.
3. **Đa phương tiện & Bảo mật:** Hỗ trợ upload đa định dạng lên tới 50MB, nhúng an toàn OpenGraph/oEmbed từ các nền tảng lập trình (GitHub Repo URLs, CodePen, StackBlitz, Figma, YouTube) và chống SSRF/XSS toàn diện.

---

## 2. DANH MỤC 5 PHÂN HỆ CHỨC NĂNG CHÍNH

| Phân hệ | Chức năng cốt lõi | Thành phần tiêu biểu |
| :--- | :--- | :--- |
| **1. Feed & Tương tác** | Sắp xếp Hot/New/Top, Search real-time, Upvote/Downvote Optimistic UI, Bookmark, Bình luận lồng nhau | `App.jsx`, `CommentComposer.jsx`, `posts.ts`, `comments.ts` |
| **2. Cộng đồng Discord** | Trang Explore tìm kiếm & lọc theo nhóm công nghệ, Banner Gradient, Join Gate trước khi đăng bài, Cài đặt Moderator | `ExploreCommunities.jsx`, `sub-settings-modal.jsx`, `subreddits.ts` |
| **3. Notebook Block Editor** | Tách block Text/Code/Image, Toolbar nội tại mỗi Cell, Combobox search 35+ ngôn ngữ + Example mẫu, Split Live Preview & Render `.ipynb` | `notebook-editor.jsx`, `language-combobox.jsx`, `text-cell-toolbar.jsx` |
| **4. Media & Embeds** | Upload ảnh/video/PDF (50MB), Lưới ảnh + Lightbox phóng to, Tự động trích xuất OpenGraph & oEmbed (kể cả link GitHub ngoài) | `MediaRenderer.jsx`, `Lightbox.jsx`, `link-preview-helper.ts` |
| **5. Tài khoản & Kiểm duyệt** | Đăng ký/Đăng nhập JWT, Hồ sơ 3 tab (Posts/Comments/Saved), Thông báo sự kiện, Report & Community Note | `ProfilePage.jsx`, `reports.ts`, `notifications.ts` |

---

## 3. CHÂN DUNG NGƯỜI DÙNG MỤC TIÊU (USER PERSONAS)

- **Sinh viên / Junior Developer:** Học tập qua bài viết hướng dẫn có code block 35+ ngôn ngữ, nhúng trực tiếp file `.ipynb` hoặc link kho GitHub bên ngoài để thảo luận.
- **Senior / Tech Lead:** Xây dựng cộng đồng công nghệ (`d/typescript`, `d/rust`), viết bài phân tích chuyên sâu dạng Notebook nhiều cell kèm live preview.
- **Moderator & Admin:** Quản lý cộng đồng, bổ nhiệm điều hành viên, xử lý báo cáo vi phạm (`Report`) và gắn ghi chú xác thực (`Community Note`).
