export interface SeedCommunitySpec {
  name: string;
  description: string;
  category: string;
  tags: string[];
  creatorUsername?: string;
}

export const RICH_COMMUNITIES: SeedCommunitySpec[] = [
  {
    name: "announcements",
    description: "The latest news, releases, and changelog updates from DevShare",
    category: "general",
    tags: ["devshare", "news", "updates"],
  },
  {
    name: "webdev",
    description: "Modern frontend engineering: React 19, CSS architecture, Vite, and Web performance",
    category: "web",
    tags: ["react", "frontend", "css", "webdev"],
    creatorUsername: "linh_frontend",
  },
  {
    name: "typescript",
    description: "TypeScript patterns, Bun tooling, type gymnastics, and JS ecosystem",
    category: "languages",
    tags: ["typescript", "javascript", "bun"],
    creatorUsername: "kai_backend",
  },
  {
    name: "backend-api",
    description: "APIs, PostgreSQL tuning, Prisma, caching strategies, and distributed backends",
    category: "backend",
    tags: ["postgresql", "prisma", "elysia", "api"],
    creatorUsername: "kai_backend",
  },
  {
    name: "ai-ml",
    description: "Practical LLM engineering, RAG pipelines, BM25 + dense vector reranking, and agents",
    category: "ai",
    tags: ["ai", "rag", "bge-m3", "bm25"],
    creatorUsername: "sara_ai",
  },
  {
    name: "devops-cloud",
    description: "Docker, Render deployments, CI/CD, observability, and cloud infrastructure",
    category: "cloud",
    tags: ["docker", "devops", "render", "ci-cd"],
    creatorUsername: "minh_devops",
  },
  {
    name: "security-systems",
    description: "Rust, OS internals, OWASP AppSec, auth hardening, and performance profiling",
    category: "systems",
    tags: ["security", "rust", "owasp", "auth"],
    creatorUsername: "tuan_sec",
  },
  {
    name: "dev-career",
    description: "System design interviews, engineering leadership, CV reviews, and side projects",
    category: "career",
    tags: ["career", "system-design", "interview"],
    creatorUsername: "hoa_career",
  },
  {
    name: "tech-news",
    description: "Breaking news in AI, NVIDIA GPUs, TSMC 2nm, ASML EUV, semiconductors, chips, and global tech",
    category: "general",
    tags: ["tech-news", "ai", "nvidia", "semiconductors", "chips"],
    creatorUsername: "tony_technews",
  },
];
