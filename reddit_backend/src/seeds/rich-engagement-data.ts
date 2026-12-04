export interface SeedCommentThread {
  postTitle: string;
  authorUsername: string;
  content: string;
  votes?: Array<{ username: string; type: "UP" | "DOWN" }>;
  replies?: Array<{
    authorUsername: string;
    content: string;
  }>;
}

export const STARTER_COMMENT_THREADS: SeedCommentThread[] = [
  {
    postTitle: "Bun vs Node.js — Performance Comparison",
    authorUsername: "kai_backend",
    content: "In our API smoke tests, Elysia on Bun starts in ~120ms and handles JSON serialization noticeably faster than Express on Node.",
    votes: [
      { username: "linh_frontend", type: "UP" },
      { username: "minh_devops", type: "UP" },
    ],
    replies: [
      {
        authorUsername: "alex_rust",
        content: "Worth noting: for CPU-heavy native addons, double check C-API edge cases before migrating blindly.",
      },
    ],
  },
  {
    postTitle: "React 19 Optimistic UI Patterns Without Extra State Libraries",
    authorUsername: "devshare_digest",
    content: "Rolling back votes cleanly on network timeout is underrated—nothing feels worse than UI showing an upvote that never saved.",
    votes: [{ username: "linh_frontend", type: "UP" }],
  },
  {
    postTitle: "PostgreSQL Indexing Mistakes That Silently Kill Latency",
    authorUsername: "minh_devops",
    content: "Also check `EXPLAIN (ANALYZE, BUFFERS)`! Half the time developers blame Prisma when a missing composite index triggered a sequential scan.",
    votes: [
      { username: "kai_backend", type: "UP" },
      { username: "tuan_sec", type: "UP" },
    ],
    replies: [
      {
        authorUsername: "kai_backend",
        content: "100% agree—`BUFFERS` exposes cache misses immediately.",
      },
    ],
  },
  {
    postTitle: "Writing Zero-Dependency Okapi BM25 + Vector Reranking in Bun",
    authorUsername: "kai_backend",
    content: "Exact token matching from BM25 is crucial for error codes like `P2002` where pure dense embeddings sometimes drift.",
    votes: [
      { username: "sara_ai", type: "UP" },
      { username: "tuan_sec", type: "UP" },
    ],
    replies: [
      {
        authorUsername: "sara_ai",
        content: "Yes! Hybrid BM25 + BGE-M3 gives exact lexical recall first, then semantic ordering on top.",
      },
    ],
  },
  {
    postTitle: "When You Don't Actually Need pgvector for Small-to-Medium Search",
    authorUsername: "sara_ai",
    content: "Smart trade-off when targeting free managed Postgres. Once candidate sets stay capped at Top-50 by PK, cosine math in JS is sub-millisecond.",
    votes: [{ username: "minh_devops", type: "UP" }],
    replies: [
      {
        authorUsername: "alex_rust",
        content: "Exactly—only add ANN indexes like HNSW when querying millions of rows without stage-1 filtering.",
      },
    ],
  },
  {
    postTitle: "Render Free Tier Survival Guide: Cold Starts, Migrations & Seeding",
    authorUsername: "tuan_sec",
    content: "Making `seed.ts` idempotent saved us from duplicate user/email crashes on every redeploy.",
    votes: [{ username: "minh_devops", type: "UP" }],
  },
  {
    postTitle: "SSRF Defense Checklist for Link Preview & Webhook Scrapers",
    authorUsername: "kai_backend",
    content: "Don't forget IPv6 `::1` and IPv4-mapped IPv6 (`::ffff:127.0.0.1`)! Attackers love bypassing naive `127.0.0.1` string checks.",
    votes: [
      { username: "tuan_sec", type: "UP" },
      { username: "alex_rust", type: "UP" },
    ],
  },
  {
    postTitle: "Why Rust's Ownership Model Feels Effortless After Week 3",
    authorUsername: "linh_frontend",
    content: "Still wrapping my head around lifetimes in async traits, though compiler errors are super helpful.",
    votes: [{ username: "alex_rust", type: "UP" }],
  },
  {
    postTitle: "Hot Take: Over-Abstracting Early Costs More Than Duplicating Twice",
    authorUsername: "hoa_career",
    content: "Rule of Three works well in fast-moving product teams. Premature DRY is harder to untangle than two small helpers.",
    votes: [
      { username: "kai_backend", type: "UP" },
      { username: "tuan_sec", type: "DOWN" },
    ],
    replies: [
      {
        authorUsername: "tuan_sec",
        content: "Fair point for UI, though for security/validation boundaries I still centralize from day 1.",
      },
    ],
  },
  {
    postTitle: "System Design Prompt: Designing a Rate Limiter That Survives Bursts",
    authorUsername: "minh_devops",
    content: "Great refresher—mentioning `X-RateLimit-Remaining` and `Retry-After` headers also scores big in backend interviews.",
    votes: [{ username: "hoa_career", type: "UP" }],
  },
  {
    postTitle: "TypeScript 5+ `satisfies` Operator Saved My Config Maps",
    authorUsername: "kai_backend",
    content: "`as const satisfies Record<string, RouteMeta>` is my favorite combo.",
    votes: [{ username: "linh_frontend", type: "UP" }],
  },
  {
    postTitle: "Code Review Habits That Make Senior Engineers Trust Your PRs",
    authorUsername: "devshare_digest",
    content: "Attaching exact test logs and keeping diffs focused cuts review turnaround time in half.",
    votes: [{ username: "hoa_career", type: "UP" }],
  },
];
