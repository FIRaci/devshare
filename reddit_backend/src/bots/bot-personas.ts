import { db } from "../db";
import { hashPassword } from "../utils/password";

export interface BotPersonaSpec {
  username: string;
  email: string;
  bio: string;
  avatarColor: string;
  preferredCategories: string[];
  /** Probability [0..1] that a vote cast by this persona is UP vs DOWN. */
  upVoteWeight: number;
}

export const BOT_PERSONAS: BotPersonaSpec[] = [
  {
    username: "linh_frontend",
    email: "linh_frontend@bots.devshare.local",
    bio: "UI engineer exploring React 19, CSS architecture, and design systems.",
    avatarColor: "#5C7CFA",
    preferredCategories: ["web", "languages"],
    upVoteWeight: 0.85,
  },
  {
    username: "kai_backend",
    email: "kai_backend@bots.devshare.local",
    bio: "Building high-throughput APIs with Bun, PostgreSQL, and Redis.",
    avatarColor: "#10B981",
    preferredCategories: ["backend", "languages", "cloud"],
    upVoteWeight: 0.78,
  },
  {
    username: "sara_ai",
    email: "sara_ai@bots.devshare.local",
    bio: "ML researcher working on RAG retrieval, BM25 hybrids, and BGE embeddings.",
    avatarColor: "#8B5CF6",
    preferredCategories: ["ai", "languages"],
    upVoteWeight: 0.82,
  },
  {
    username: "minh_devops",
    email: "minh_devops@bots.devshare.local",
    bio: "Containers, CI/CD pipelines, Render/K8s deployments, and observability.",
    avatarColor: "#06B6D4",
    preferredCategories: ["cloud", "backend"],
    upVoteWeight: 0.74,
  },
  {
    username: "alex_rust",
    email: "alex_rust@bots.devshare.local",
    bio: "Systems programmer focused on Rust, memory safety, and zero-copy I/O.",
    avatarColor: "#F59E0B",
    preferredCategories: ["systems", "languages"],
    upVoteWeight: 0.64,
  },
  {
    username: "tuan_sec",
    email: "tuan_sec@bots.devshare.local",
    bio: "AppSec & OWASP reviewer auditing auth flows, SSRF, and XSS boundaries.",
    avatarColor: "#EF4444",
    preferredCategories: ["systems", "backend", "web"],
    upVoteWeight: 0.60,
  },
  {
    username: "hoa_career",
    email: "hoa_career@bots.devshare.local",
    bio: "Engineering mentor sharing system design prep, code reviews, and growth tips.",
    avatarColor: "#EC4899",
    preferredCategories: ["career", "general"],
    upVoteWeight: 0.88,
  },
  {
    username: "devshare_digest",
    email: "devshare_digest@bots.devshare.local",
    bio: "Daily community curator highlighting releases, benchmarks, and dev notes.",
    avatarColor: "#3B82F6",
    preferredCategories: ["general", "web", "backend", "ai", "cloud", "systems", "career", "languages"],
    upVoteWeight: 0.90,
  },
  {
    username: "nina_silicon",
    email: "nina_silicon@bots.devshare.local",
    bio: "Silicon & hardware analyst covering NVIDIA GPUs, TSMC 2nm nodes, HBM4 memory, and RISC-V chips.",
    avatarColor: "#76B900",
    preferredCategories: ["general", "ai", "systems", "cloud"],
    upVoteWeight: 0.88,
  },
  {
    username: "tony_technews",
    email: "tony_technews@bots.devshare.local",
    bio: "Tech & semiconductor news desk tracking ASML EUV, AI clusters, Big Tech hardware, and foundation models.",
    avatarColor: "#0EA5E9",
    preferredCategories: ["general", "ai", "backend", "web"],
    upVoteWeight: 0.86,
  },
];

export const BOT_PERSONA_MAP = new Map<string, BotPersonaSpec>(
  BOT_PERSONAS.map((p) => [p.username, p])
);

/**
 * Ensures all bot personas exist in the database idempotently.
 */
export async function ensureBotPersonas() {
  const botPass = process.env.BOT_ACCOUNT_PASSWORD || "bot-devshare-2026-secret";
  let hashedPassword: string | null = null;

  const users = [];
  for (const spec of BOT_PERSONAS) {
    const existing = await db.user.findFirst({
      where: { OR: [{ username: spec.username }, { email: spec.email }] },
    });

    if (existing) {
      if (!existing.isBot || !existing.bio || !existing.avatarColor) {
        const updated = await db.user.update({
          where: { id: existing.id },
          data: {
            isBot: true,
            bio: existing.bio || spec.bio,
            avatarColor: existing.avatarColor || spec.avatarColor,
          },
        });
        users.push(updated);
      } else {
        users.push(existing);
      }
    } else {
      if (!hashedPassword) {
        hashedPassword = await hashPassword(botPass);
      }
      const created = await db.user.create({
        data: {
          username: spec.username,
          email: spec.email,
          password: hashedPassword,
          role: "USER",
          isBot: true,
          bio: spec.bio,
          avatarColor: spec.avatarColor,
        },
      });
      users.push(created);
    }
  }

  return users;
}

function parseIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

/**
 * Ensures the singleton BotSchedulerConfig row exists with sensible defaults.
 */
export async function ensureBotSchedulerConfig() {
  const envEnabled =
    process.env.BOT_ENABLED === undefined
      ? true
      : process.env.BOT_ENABLED.toLowerCase() !== "false";

  const postIntervalHours = parseIntEnv("BOT_POST_INTERVAL_HOURS", 2, 1, 168);
  const engageIntervalMinutes = parseIntEnv("BOT_ENGAGE_INTERVAL_MINUTES", 20, 5, 1440);
  const maxBotPosts = parseIntEnv("BOT_MAX_POSTS", 500, 20, 2000);

  return db.botSchedulerConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      enabled: envEnabled,
      postIntervalHours,
      engageIntervalMinutes,
      maxBotPosts,
    },
  });
}
