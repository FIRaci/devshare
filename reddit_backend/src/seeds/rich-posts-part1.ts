export interface SeedPostSpec {
  title: string;
  sub: string;
  authorUsername?: string;
  tags: string[];
  hoursAgo: number;
  content: string;
  /** Target initial vote distribution: [upvotesCount, downvotesCount] */
  voteMix?: [number, number];
}

export const RICH_POSTS_PART_1: SeedPostSpec[] = [
  {
    title: "Welcome to DevShare!",
    sub: "announcements",
    tags: ["devshare", "welcome"],
    hoursAgo: 336,
    voteMix: [7, 0],
    content: "DevShare is your community hub for developers. Share notebook articles, benchmark findings, vote on content, and connect with devs worldwide. Built with Bun, Elysia, Prisma and React.",
  },
  {
    title: "Getting started with DevShare",
    sub: "announcements",
    tags: ["guide", "setup"],
    hoursAgo: 310,
    voteMix: [6, 0],
    content: "Just run `run.bat` (or `npm run start-db && npm run dev`) and you are good to go! Make sure Docker Desktop is running first. The app starts at `http://localhost:5173`.\n\n```bash\nnpm run start-db\ncd reddit_backend && bunx prisma db push && bun run src/seed.ts\n```",
  },
  {
    title: "Why TypeScript is a must in 2025",
    sub: "typescript",
    tags: ["typescript", "best-practices"],
    hoursAgo: 288,
    voteMix: [6, 1],
    content: "TypeScript has become the standard for large-scale JavaScript projects. Structural typing, discriminated unions, and IDE refactoring make shipping full-stack code dramatically safer.",
  },
  {
    title: "Bun vs Node.js — Performance Comparison",
    sub: "webdev",
    tags: ["bun", "nodejs", "performance"],
    hoursAgo: 264,
    voteMix: [7, 1],
    content: "Bun is significantly faster than Node.js in cold start, TypeScript execution, and SQL/HTTP throughput. Its built-in bundler and test runner cut tooling friction sharply.\n\n```ts\nconst server = Bun.serve({\n  port: 3001,\n  fetch: () => Response.json({ ok: true }),\n});\n```",
  },
  {
    title: "React 19 Optimistic UI Patterns Without Extra State Libraries",
    sub: "webdev",
    authorUsername: "linh_frontend",
    tags: ["react", "hooks", "ux"],
    hoursAgo: 220,
    voteMix: [6, 1],
    content: "Using optimistic state for upvote/downvote and bookmark toggles makes feeds feel instant even over mobile 4G. Always keep an explicit rollback path when the API returns non-2xx.\n\n```jsx\nfunction handleOptimisticVote(nextType, rollback) {\n  applyLocalVote(nextType);\n  fetchVote(nextType).catch(() => rollback());\n}\n```",
  },
  {
    title: "CSS Custom Properties for Zero-Flash Dark & Light Themes",
    sub: "webdev",
    authorUsername: "linh_frontend",
    tags: ["css", "design-system", "themes"],
    hoursAgo: 185,
    voteMix: [5, 0],
    content: "Semantic tokens (`--bg`, `--surface`, `--surface-1`, `--border`, `--primary`) let components adapt cleanly across themes without duplicating selectors. Never hardcode light backgrounds inside popovers!\n\n```css\n:root[data-theme='dark'] {\n  --surface-1: #161b26;\n  --text-1: #f3f6fc;\n  --primary: #5c7cfa;\n}\n```",
  },
  {
    title: "Preventing Layout Shift When Rendering Embedded Notebooks",
    sub: "webdev",
    authorUsername: "devshare_digest",
    tags: ["web-vitals", "frontend", "notebook"],
    hoursAgo: 140,
    voteMix: [4, 2],
    content: "Rich feeds mixing images, video players, and code cells suffer severe CLS if media containers lack aspect-ratio reservations. Wrapping inline embeds with `aspect-ratio: 16 / 9` fixes jumpiness.\n\n- Reserve container dimensions before decoding\n- Lazy-load below-the-fold media\n- Clamp feed card height with an explicit expand link",
  },
  {
    title: "PostgreSQL Indexing Mistakes That Silently Kill Latency",
    sub: "backend-api",
    authorUsername: "kai_backend",
    tags: ["postgresql", "indexing", "sql"],
    hoursAgo: 118,
    voteMix: [7, 0],
    content: "Leading-wildcard `ILIKE '%term%'` scans skip B-Tree indexes completely. For feed sorting and filtering, match your composite index column order to the `WHERE` + `ORDER BY` predicates.\n\n```sql\nCREATE INDEX idx_posts_sub_created\nON \"Post\" (\"subredditId\", \"createdAt\" DESC);\n```",
  },
  {
    title: "Prisma Connection Pooling in Serverless & Free PaaS Tiers",
    sub: "backend-api",
    authorUsername: "kai_backend",
    tags: ["prisma", "postgresql", "performance"],
    hoursAgo: 96,
    voteMix: [5, 1],
    content: "When deploying on 512MB RAM containers, setting `pool.max = 10` with bounded `idleTimeoutMillis` prevents connection exhaustion across restarts.\n\n```ts\nconst pool = new Pool({\n  connectionString: process.env.DATABASE_URL,\n  max: 10,\n  idleTimeoutMillis: 30000,\n});\n```",
  },
  {
    title: "Why Offset Pagination Breaks Real-Time Feeds (Use Keyset Cursors)",
    sub: "backend-api",
    authorUsername: "minh_devops",
    tags: ["api", "pagination", "architecture"],
    hoursAgo: 72,
    voteMix: [4, 2],
    content: "`OFFSET 5000` still scans and discards 5000 rows inside Postgres, and shows duplicate posts whenever new articles arrive mid-scroll. Keyset pagination (`createdAt < cursor`) stays O(log N).",
  },
  {
    title: "Discriminated Unions & Exhaustiveness Checking in TypeScript",
    sub: "typescript",
    authorUsername: "kai_backend",
    tags: ["typescript", "type-safety"],
    hoursAgo: 64,
    voteMix: [6, 0],
    content: "Replace loose boolean flags (`isLoading`, `isError`, `data`) with tagged unions and a `never` helper so missing branches fail at compile time.\n\n```ts\ntype AsyncState<T> =\n  | { status: 'loading' }\n  | { status: 'error'; message: string }\n  | { status: 'ready'; data: T };\n```",
  },
  {
    title: "Writing Zero-Dependency Okapi BM25 + Vector Reranking in Bun",
    sub: "ai-ml",
    authorUsername: "sara_ai",
    tags: ["bm25", "bge-m3", "search", "ai"],
    hoursAgo: 52,
    voteMix: [8, 0],
    content: "Two-stage retrieval gives the best trade-off for technical developer search:\n1. **BM25 Top-50** captures exact symbols (`P2002`, `useEffect`, `Elysia`) fast in memory.\n2. **BGE-M3 dense reranking** orders top candidates by semantic intent with graceful fallback.\n\n```ts\nconst score = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgDl))));\n```",
  },
  {
    title: "Chunking Code Notebooks for Dense Embeddings Without Losing Context",
    sub: "ai-ml",
    authorUsername: "sara_ai",
    tags: ["rag", "embeddings", "notebook"],
    hoursAgo: 44,
    voteMix: [5, 1],
    content: "Splitting `.ipynb` or markdown articles strictly by character count slices fenced code blocks in half. Parse cells first so markdown headings travel alongside their corresponding code block.",
  },
];
