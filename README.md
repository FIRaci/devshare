# 🌐 DevShare

> A modern, full-featured platform for developers combining **Reddit-style Communities & Feed**, **Jupyter-style Notebook Article Editor (35+ languages)**, and **GitHub-style Repositories & Commits**.

<div align="center">
  <img src="https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Bun-%23000000.svg?style=for-the-badge&logo=bun&logoColor=white" alt="Bun" />
  <img src="https://img.shields.io/badge/ElysiaJS-%23F8C300.svg?style=for-the-badge&logo=elysiajs&logoColor=black" alt="ElysiaJS" />
  <img src="https://img.shields.io/badge/Prisma-3982CE?style=for-the-badge&logo=Prisma&logoColor=white" alt="Prisma 7" />
  <img src="https://img.shields.io/badge/postgres-%23316192.svg?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
</div>

<br />

## 🚀 Key Features

- **Reddit-Style Technical Feed & Threaded Discussions:** Sort by Hot/New/Top, real-time search, Optimistic Upvote/Downvote, multi-level nested comments, bookmarks, and event notifications.
- **Discord-Style Communities (`ExploreCommunities`):** Curated theme gradients, category filtering, community moderator management, and mandatory **Join Gate** before publishing.
- **Jupyter-Style Notebook Article Editor:** Multi-cell composer (`Text`, `Code`, `Image`), per-cell formatting toolbar (`B`, `I`, `H2`, `<>`, `Quote`, `List`, `---`), searchable **35+ language combobox** with curated boilerplate examples, and live **Editor / Split View / Full Preview** modes.
- **GitHub-Style Virtual Git Repositories & Commits:** Create Public/Private repositories, browse nested folder trees & `README.md`, read files with syntax highlighting & Markdown preview, perform **Web Commits** (create, edit, upload, delete), inspect commit history & line-by-line `+`/`-` **Diff Viewer**, Star repos, and attach repositories directly to community posts (`Share to Feed`).
- **Rich Media & Safe Embeds:** Upload images/videos/PDFs up to 50MB, Lightbox gallery, and SSRF-safe OpenGraph/oEmbed previews for GitHub, YouTube, CodePen, StackBlitz, Figma, X/Twitter, TikTok, and Facebook.
- **Light & Dark Design System:** Semantic CSS custom variables (`--primary: #5C7CFA`, `Plus Jakarta Sans`, `Fira Code`) with seamless theme switching.

## 🛠 Tech Stack

- **Frontend:** React 19, Vite 8, Framer Motion 12, Lucide React, React Hot Toast
- **Backend:** Bun Runtime, ElysiaJS, `@elysiajs/jwt`, `@elysiajs/cors`, TypeBox validation
- **Database:** PostgreSQL 15 (Dockerized) + Prisma ORM 7 (`@prisma/adapter-pg`)

## 💻 Getting Started

1. **Start PostgreSQL Database (Docker required):**
   ```bash
   npm run start-db
   ```
2. **Sync Prisma Schema & Seed (first run):**
   ```bash
   cd reddit_backend && bunx prisma db push && bun run src/seed.ts
   ```
3. **Start Backend & Frontend simultaneously:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:3001`

## 📚 Documentation & Slides

- Master Features & Tools Guide: [docs/devshare-features-and-tools-guide.md](file:///d:/Test3/docs/devshare-features-and-tools-guide.md)
- LaTeX Report & PDF: `docs/devshare-technical-report.tex` & `docs/devshare-technical-report.pdf`
- Presentation Slides: `docs/DevShare-Presentation.pptx`
