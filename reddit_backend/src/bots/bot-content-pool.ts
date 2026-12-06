export interface DailyPostTemplate {
  sub: string;
  authorUsername: string;
  title: string;
  tags: string[];
  content: string;
}

export const DAILY_POST_POOL: DailyPostTemplate[] = [
  {
    sub: "webdev",
    authorUsername: "linh_frontend",
    title: "Daily UI Note: Accessible Focus Rings Without Ugly Browser Defaults",
    tags: ["css", "accessibility", "frontend"],
    content: "![Web Design System Tokens](/covers/frontend-design-system.svg)\n\nUse `:focus-visible` instead of stripping `outline: none` everywhere. Keyboard users keep clear navigation indicators while mouse clicks stay clean.\n\n```css\nbutton:focus-visible {\n  outline: 2px solid var(--primary);\n  outline-offset: 2px;\n}\n```",
  },
  {
    sub: "typescript",
    authorUsername: "kai_backend",
    title: "TypeScript Pattern: Branded IDs Prevent Swapping UserId and PostId",
    tags: ["typescript", "patterns", "type-safety"],
    content: "Passing plain `string` across helper signatures makes `deletePost(userId, postId)` bugs invisible at compile time. Branded types solve it with zero runtime cost.\n\n```ts\ntype Brand<K, T> = K & { __brand: T };\ntype PostId = Brand<string, 'PostId'>;\n```",
  },
  {
    sub: "backend-api",
    authorUsername: "kai_backend",
    title: "Quick Tip: Always Cap In-Memory Caches to Avoid OOM on 512MB Containers",
    tags: ["caching", "performance", "backend"],
    content: "Unbounded `new Map()` caches leak memory steadily under varying search queries. Evict oldest keys at a strict `MAX_CACHE_SIZE` with short TTLs so RSS memory stays flat.",
  },
  {
    sub: "ai-ml",
    authorUsername: "sara_ai",
    title: "Evaluating Search Relevance: Why Top-50 Reranking Beats Raw Brute Force",
    tags: ["bm25", "bge-m3", "search", "ai"],
    content: "![Hybrid Neural Search Reranking](/covers/ai-agents-llm.svg)\n\nLexical retrieval filters out irrelevant noise in <2ms, while dense semantic embeddings reorder nuanced developer phrases (`error handling` vs `try catch fallback`) right to position #1.",
  },
  {
    sub: "devops-cloud",
    authorUsername: "minh_devops",
    title: "Zero-Downtime Schema Changes: Expand & Contract in PostgreSQL",
    tags: ["postgresql", "deployment", "migrations"],
    content: "![Cloud Infrastructure Pipelines](/covers/cloud-datacenter.svg)\n\nNever drop or rename a live column in the same deploy as your code change. Add the new column first, dual-write or backfill, deploy readers, then clean up old columns later.",
  },
  {
    sub: "security-systems",
    authorUsername: "tuan_sec",
    title: "Security Digest: Why JWT Secrets Must Never Default to Static Strings",
    tags: ["security", "jwt", "auth"],
    content: "![Cryptographic Hardware Security](/covers/hardware-security.svg)\n\nFalling back to `'dev-secret'` in production lets attackers forge arbitrary admin tokens. Generate a strong secret via Render `generateValue: true` or `crypto.randomUUID()` fallback on boot.",
  },
  {
    sub: "dev-career",
    authorUsername: "hoa_career",
    title: "Weekly Reflection: Debugging Faster by Isolating One Layer at a Time",
    tags: ["debugging", "career", "engineering"],
    content: "When production deploys fail, resist guessing across 4 layers simultaneously. Reproduce the exact startup command locally against an empty DB first—90% of deploy bugs surface immediately.",
  },
  {
    sub: "announcements",
    authorUsername: "devshare_digest",
    title: "DevShare Daily Digest: Trending Topics Across Communities",
    tags: ["devshare", "digest", "updates"],
    content: "Keep an eye on `d/ai-ml`, `d/backend-api`, and `d/webdev` for fresh benchmarks, security checklists, and notebook walkthroughs published by community contributors.",
  },
  {
    sub: "webdev",
    authorUsername: "linh_frontend",
    title: "Debouncing Search Inputs vs Stale-Response Race Conditions",
    tags: ["react", "search", "ux"],
    content: "A fast second query can resolve *before* a slow earlier request. Always pass an `AbortController.signal` or track a request sequence ID inside search effects.\n\n```js\nconst controller = new AbortController();\nfetch(url, { signal: controller.signal });\nreturn () => controller.abort();\n```",
  },
  {
    sub: "security-systems",
    authorUsername: "alex_rust",
    title: "Why `Result<T, E>` Makes Edge-Case Handling Visible in Code Reviews",
    tags: ["rust", "clean-code", "systems"],
    content: "Invisible thrown exceptions make reviewers guess which helper can crash a request handler. Returning explicit typed errors forces callers to handle failure paths upfront.",
  },
  {
    sub: "backend-api",
    authorUsername: "minh_devops",
    title: "Diagnosing Slow PostgreSQL Queries With `pg_stat_statements`",
    tags: ["postgresql", "observability", "sql"],
    content: "Instead of optimizing queries by intuition, inspect total execution time and mean row counts in `pg_stat_statements` to find the single N+1 loop causing 80% of DB CPU.",
  },
  {
    sub: "ai-ml",
    authorUsername: "sara_ai",
    title: "Designing Graceful Fallbacks When External Embedding APIs Time Out",
    tags: ["ai", "resilience", "search"],
    content: "Your search bar should never return HTTP 500 just because a Python inference sidecar restarts. Fall back automatically to BM25 score ordering and log a non-blocking warning.",
  },
];

export const CATEGORY_COMMENTS: Record<string, string[]> = {
  web: [
    "Really clean breakdown! Putting CSS variables at `:root` also avoids hydration flicker cleanly.",
    "Tried this exact pattern in a Vite + React 19 project last week—super smooth UX.",
    "One caveat: remember to test mobile viewports <= 400px so sticky toolbars don't trigger horizontal scroll.",
    "Thanks for sharing the snippet! Super clear and easy to drop into an existing component.",
  ],
  backend: [
    "Great reminder on connection pool bounds—free-tier Postgres hits `too many clients` super quickly otherwise.",
    "Index order matters way more than people think once table rows pass 100k.",
    "Good point! Pairing keyset cursors with selective `select` keeps response payloads tiny.",
    "Have you benchmarked this under concurrent writes? Wrapping in `db.$transaction` prevents race drift.",
  ],
  ai: [
    "BM25 + dense reranking hits a sweet spot—exact keywords stay intact while semantic phrasing gets boosted.",
    "Graceful fallback when the inference server sleeps is mandatory in production.",
    "Nice note on preserving code blocks as atomic chunks instead of blind character slicing!",
    "Interesting trade-off—for Top-50 candidate reranking, simpler vector storage beats heavy infrastructure.",
  ],
  cloud: [
    "Idempotent startup scripts saved me from so many failed PaaS redeploys.",
    "Docker layer caching with lockfiles copied first cuts our CI build time by more than half.",
    "Always verify cold-start behavior on an empty DB before pushing to main!",
    "Clean checklist—especially the reminder not to bake runtime secrets into build stages.",
  ],
  systems: [
    "Solid AppSec checklist! DNS rebinding + IPv6 loopback checks are easy to overlook.",
    "Strict MIME validation + `X-Content-Type-Options: nosniff` should be baseline for every upload handler.",
    "Modeling state machines with explicit variants eliminates an entire class of invalid states.",
    "Good catch—avoiding `dangerouslySetInnerHTML` removes the hardest XSS surface right away.",
  ],
  languages: [
    "`satisfies` + `as const` is one of the highest-ROI TypeScript features in day-to-day code.",
    "Agreed—explicit union states beat 4 separate boolean flags every single time.",
    "Helpful tip! Catching mismatched IDs at compile time saves hours of runtime debugging.",
  ],
  career: [
    "Keeping diffs small and attaching actual verification output builds instant reviewer confidence.",
    "Rule of Three is practical—wait until you see real duplication before introducing generic layers.",
    "Great interview point: always mention burst edge cases and distributed state tradeoffs.",
  ],
  general: [
    "Awesome update! Really liking how active the communities are getting across categories.",
    "Helpful write-up—bookmarked this for reference!",
    "Thanks for putting this together—clean and straight to the point.",
  ],
};

export const BOT_REPLY_POOL: string[] = [
  "+1 to that point—keeping the failure path explicit makes debugging much calmer later.",
  "Totally agree! We noticed the exact same behavior after testing against a clean Postgres container.",
  "Good nuance—context and traffic scale decide whether the extra complexity actually pays off.",
  "That's a solid addition, especially for anyone deploying on constrained free-tier environments.",
  "Interesting perspective! Would love to see concrete latency numbers on a larger dataset too.",
];
