# TỔNG QUAN DỰ ÁN & PRODUCT DEFINITION REPORT (PDR - DEVSHARE)

> **Tên dự án:** DevShare  
> **Phiên bản:** 3.0.0  
> **Khẩu hiệu:** Your community hub for developers — Where Discussions Meet Source Code.  
> **Định vị sản phẩm:** Nền tảng tích hợp giữa **Bảng tin Cộng đồng (Reddit)**, **Trình soạn thảo kỹ thuật đa Cell (Jupyter Notebook)** và **Quản lý Kho mã nguồn & Commit (GitHub)**.

---

## 1. TẦM NHÌN SẢN PHẨM & GIÁ TRỊ CỐT LÕI

**DevShare** giải quyết sự phân mảnh công cụ của lập trình viên khi phải chuyển đổi liên tục giữa diễn đàn thảo luận (Reddit/StackOverflow), công cụ viết blog kỹ thuật (Dev.to/Medium) và kho lưu trữ mã nguồn (GitHub):

1. **Thảo luận Cộng đồng Tốc độ cao:** Cộng đồng chuyên đề theo mô hình Subreddits (`d/:name`) thiết kế theo phong cách trực quan của Discord kèm cơ chế Join Gate bảo vệ chất lượng thảo luận.
2. **Soạn thảo Kỹ thuật Chuẩn Notebook:** Kết hợp văn bản Markdown, 35+ ngôn ngữ lập trình có boilerplate mẫu và chèn ảnh xen kẽ trực tiếp thành từng block độc lập, xem trước song song thời gian thực.
3. **Lưu trữ Mã nguồn & Commit Trực tiếp:** Tích hợp hệ thống Virtual Git lưu trữ repository, cây thư mục phân cấp, lịch sử commit, visual diff viewer và đính kèm mã nguồn trực tiếp lên bảng tin cộng đồng.
4. **Đa phương tiện & Bảo mật:** Hỗ trợ upload đa định dạng lên tới 50MB, nhúng an toàn từ các nền tảng lập trình (GitHub, CodePen, StackBlitz, Figma, YouTube) và chống SSRF/XSS toàn diện.

---

## 2. DANH MỤC 6 PHÂN HỆ CHỨC NĂNG CHÍNH

| Phân hệ | Chức năng cốt lõi | Thành phần tiêu biểu |
| :--- | :--- | :--- |
| **1. Feed & Tương tác** | Sắp xếp Hot/New/Top, Search real-time, Upvote/Downvote Optimistic UI, Bookmark, Bình luận lồng nhau | `App.jsx`, `CommentComposer.jsx`, `posts.ts`, `comments.ts` |
| **2. Cộng đồng Discord** | Trang Explore tìm kiếm & lọc theo nhóm công nghệ, Banner Gradient, Join Gate trước khi đăng bài, Cài đặt Moderator | `ExploreCommunities.jsx`, `sub-settings-modal.jsx`, `subreddits.ts` |
| **3. Notebook Block Editor** | Tách block Text/Code/Image, Toolbar nội tại mỗi Cell, Combobox search 35+ ngôn ngữ + Example mẫu, Split Live Preview | `notebook-editor.jsx`, `language-combobox.jsx`, `text-cell-toolbar.jsx` |
| **4. Repositories & Commits** | Tạo Repo Public/Private, Duyệt cây thư mục & Breadcrumb, Đọc code tô màu cú pháp, Web Commit (Create/Upload/Edit/Delete), Diff Viewer `+`/`-`, Star & Share to Feed | `repo-container-view.jsx`, `repo-commit-diff-viewer.jsx`, `repositories.ts` |
| **5. Media & Embeds** | Upload ảnh/video/PDF (50MB), Lưới ảnh + Lightbox phóng to, Tự động trích xuất OpenGraph & oEmbed an toàn | `MediaRenderer.jsx`, `Lightbox.jsx`, `link-preview-helper.ts` |
| **6. Tài khoản & Kiểm duyệt** | Đăng ký/Đăng nhập JWT, Hồ sơ 4 tab (Posts/Repos/Comments/Saved), Thông báo sự kiện, Report & Community Note | `ProfilePage.jsx`, `profile-repos-tab.jsx`, `reports.ts`, `notifications.ts` |

---

## 3. CHÂN DUNG NGƯỜI DÙNG MỤC TIÊU (USER PERSONAS)

- **Sinh viên / Junior Developer:** Học tập qua bài viết hướng dẫn có code block 35+ ngôn ngữ, chia sẻ mini-project trên DevShare Repo để cộng đồng review trực tiếp từng dòng commit/diff.
- **Senior / Tech Lead:** Xây dựng cộng đồng công nghệ (`d/typescript`, `d/rust`), viết bài phân tích chuyên sâu dạng Notebook nhiều cell, đính kèm repository thực tế vào bài viết để thảo luận.
- **Moderator & Admin:** Quản lý cộng đồng, bổ nhiệm điều hành viên, xử lý báo cáo vi phạm (`Report`) và gắn ghi chú xác thực (`Community Note`).
