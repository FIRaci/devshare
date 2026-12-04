import { db as prisma } from "./db";

const SAMPLE_COMMUNITIES = [
  { name: "announcements", description: "The latest news and updates from DevShare", category: "general", tags: ["devshare", "news", "updates"] },
  { name: "webdev", description: "Everything about web development", category: "web", tags: ["react", "frontend", "css", "webdev"] },
  { name: "typescript", description: "TypeScript tips, tricks, and discussions", category: "languages", tags: ["typescript", "javascript", "bun"] },
];

const SAMPLE_POSTS = [
  { title: "Welcome to DevShare!", content: "DevShare is your community hub for developers. Share ideas, vote on content, and connect with devs worldwide. Built with Bun, Elysia, Prisma and React.", sub: "announcements", tags: ["devshare", "welcome"] },
  { title: "Getting started with DevShare", content: "Just run run.bat and you are good to go! Make sure Docker Desktop is running first. The app starts at http://localhost:5173.", sub: "announcements", tags: ["guide", "setup"] },
  { title: "Why TypeScript is a must in 2025", content: "TypeScript has become the standard for large-scale JavaScript projects. Type safety, better tooling, and improved developer experience make it essential.", sub: "typescript", tags: ["typescript", "best-practices"] },
  { title: "Bun vs Node.js — Performance Comparison", content: "Bun is significantly faster than Node.js in most benchmarks. Its built-in bundler, transpiler, and package manager make it a compelling all-in-one solution.", sub: "webdev", tags: ["bun", "nodejs", "performance"] },
];

/**
 * Idempotently ensure the default admin account, starter communities, and sample posts exist.
 * Safe to call both on backend startup (e.g. Render deploy) and via `bun run src/seed.ts`.
 */
export async function ensureDefaultSeed() {
  const adminUsername = (process.env.ADMIN_USERNAME || "devshare_admin").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@devshare.dev").trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "password123";

  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ username: adminUsername }, { email: adminEmail }] },
  });
  const hashedPassword = existingUser ? existingUser.password : await Bun.password.hash(adminPassword);

  const adminUser = existingUser
    ? await prisma.user.update({
        where: { id: existingUser.id },
        data: { role: "ADMIN" },
      })
    : await prisma.user.create({
        data: {
          username: adminUsername,
          email: adminEmail,
          password: hashedPassword,
          role: "ADMIN",
        },
      });

  const subs = await Promise.all(
    SAMPLE_COMMUNITIES.map((c) =>
      prisma.subreddit.upsert({
        where: { name: c.name },
        update: { category: c.category },
        create: {
          name: c.name,
          description: c.description,
          category: c.category,
          tags: c.tags,
          creatorId: adminUser.id,
          moderators: { connect: { id: adminUser.id } },
        },
      })
    )
  );

  await Promise.all(
    subs.map((s) =>
      prisma.subscription.upsert({
        where: { userId_subredditId: { userId: adminUser.id, subredditId: s.id } },
        update: {},
        create: { userId: adminUser.id, subredditId: s.id },
      })
    )
  );

  const subMap = Object.fromEntries(subs.map((s) => [s.name, s.id]));

  for (const post of SAMPLE_POSTS) {
    const existing = await prisma.post.findFirst({
      where: { title: post.title, subredditId: subMap[post.sub] },
    });
    if (!existing) {
      await prisma.post.create({
        data: {
          title: post.title,
          content: post.content,
          tags: post.tags,
          authorId: adminUser.id,
          subredditId: subMap[post.sub],
        },
      });
    } else if (!existing.tags?.length && post.tags?.length) {
      await prisma.post.update({ where: { id: existing.id }, data: { tags: post.tags } });
    }
  }
}
