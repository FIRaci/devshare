import { db, invalidateCache } from "../db";
import { invalidateBm25Index } from "../utils/bm25-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { normalizeTags } from "../utils/tag-helper";
import { DAILY_POST_POOL, type DailyPostTemplate } from "./bot-content-pool";
import { TECH_NEWS_POST_POOL } from "./bot-tech-news-pool";
import { ensureBotPersonas } from "./bot-personas";

export interface PostBotRunResult {
  executed: boolean;
  reason?: string;
  createdCount?: number;
  postId?: string;
  title?: string;
  author?: string;
  subreddit?: string;
  posts?: Array<{ postId: string; title: string; author: string; subreddit: string }>;
}

const ALL_POST_POOLS: DailyPostTemplate[] = [...TECH_NEWS_POST_POOL, ...DAILY_POST_POOL];

/**
 * Publishes scheduled developer & tech/AI/chip news articles authored by bot personas.
 * Respects `maxBotPosts` to prevent unbounded database growth on free tiers.
 */
export async function runDailyPostCycle(maxBotPosts = 500, postsPerCycle = 2): Promise<PostBotRunResult> {
  let bots = await db.user.findMany({
    where: { isBot: true },
    select: { id: true, username: true },
  });
  if (bots.length === 0) {
    bots = await ensureBotPersonas();
  }

  const botIds = bots.map((b) => b.id);
  const currentBotPostCount = await db.post.count({
    where: { authorId: { in: botIds } },
  });

  if (currentBotPostCount >= maxBotPosts) {
    return {
      executed: false,
      reason: `Reached maxBotPosts cap (${currentBotPostCount}/${maxBotPosts})`,
    };
  }

  const [existingTitlesRows, subreddits] = await Promise.all([
    db.post.findMany({ select: { title: true } }),
    db.subreddit.findMany({ select: { id: true, name: true } }),
  ]);

  if (subreddits.length === 0) {
    return { executed: false, reason: "No communities available" };
  }

  const existingTitles = new Set(existingTitlesRows.map((r) => r.title));
  const botByUsername = new Map(bots.map((b) => [b.username, b]));
  const subByName = new Map(subreddits.map((s) => [s.name, s]));

  const targetCount = Math.min(postsPerCycle, maxBotPosts - currentBotPostCount);
  const usedSubsInCycle = new Set<string>();
  const createdSummaries: Array<{ postId: string; title: string; author: string; subreddit: string }> = [];

  for (let slot = 0; slot < targetCount; slot++) {
    const primaryPool = slot % 2 === 0 ? TECH_NEWS_POST_POOL : DAILY_POST_POOL;
    const secondaryPool = slot % 2 === 0 ? DAILY_POST_POOL : TECH_NEWS_POST_POOL;

    let selectedTemplate =
      primaryPool.find((t) => !existingTitles.has(t.title) && !usedSubsInCycle.has(t.sub)) ||
      primaryPool.find((t) => !existingTitles.has(t.title)) ||
      secondaryPool.find((t) => !existingTitles.has(t.title) && !usedSubsInCycle.has(t.sub)) ||
      secondaryPool.find((t) => !existingTitles.has(t.title));
    let finalTitle = selectedTemplate?.title || "";

    if (!selectedTemplate) {
      const idx = (currentBotPostCount + slot) % ALL_POST_POOLS.length;
      selectedTemplate = ALL_POST_POOLS[idx];
      const dateTag = new Date().toISOString().slice(0, 10);
      let edition = 2;
      finalTitle = `${selectedTemplate.title} (${dateTag})`;
      while (existingTitles.has(finalTitle)) {
        finalTitle = `${selectedTemplate.title} (${dateTag} #${edition++})`;
      }
    }

    existingTitles.add(finalTitle);
    usedSubsInCycle.add(selectedTemplate.sub);

    const author =
      botByUsername.get(selectedTemplate.authorUsername) ||
      bots[(currentBotPostCount + slot) % bots.length];
    const subreddit = subByName.get(selectedTemplate.sub) || subreddits[0];

    const post = await db.post.create({
      data: {
        title: finalTitle,
        content: selectedTemplate.content,
        tags: normalizeTags(selectedTemplate.tags),
        authorId: author.id,
        subredditId: subreddit.id,
      },
    });

    const humanSubscribers = await db.subscription.findMany({
      where: {
        subredditId: subreddit.id,
        userId: { not: author.id },
        user: { isBot: false },
      },
      select: { userId: true },
      take: 50,
    });

    if (humanSubscribers.length > 0) {
      await db.notification.createMany({
        data: humanSubscribers.map((s) => ({
          type: "POST_IN_SUBREDDIT",
          userId: s.userId,
          actorId: author.id,
          postId: post.id,
          subredditId: subreddit.id,
          message: post.title.slice(0, 80),
        })),
      });
    }

    enqueuePostVectorSync(post.id);
    createdSummaries.push({
      postId: post.id,
      title: post.title,
      author: author.username,
      subreddit: subreddit.name,
    });
  }

  await db.botSchedulerConfig.updateMany({
    where: { id: "default" },
    data: {
      lastPostRunAt: new Date(),
      totalBotPosts: { increment: createdSummaries.length },
    },
  });

  invalidateCache("posts:");
  invalidateCache("subs:all");
  invalidateCache("tags:all");
  invalidateBm25Index();

  const first = createdSummaries[0];
  return {
    executed: createdSummaries.length > 0,
    createdCount: createdSummaries.length,
    postId: first?.postId,
    title: first?.title,
    author: first?.author,
    subreddit: first?.subreddit,
    posts: createdSummaries,
  };
}
