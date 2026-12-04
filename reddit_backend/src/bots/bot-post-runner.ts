import { db, invalidateCache } from "../db";
import { invalidateBm25Index } from "../utils/bm25-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { normalizeTags } from "../utils/tag-helper";
import { DAILY_POST_POOL } from "./bot-content-pool";
import { ensureBotPersonas } from "./bot-personas";

export interface PostBotRunResult {
  executed: boolean;
  reason?: string;
  postId?: string;
  title?: string;
  author?: string;
  subreddit?: string;
}

/**
 * Publishes one scheduled developer article authored by a bot persona.
 * Respects `maxBotPosts` to prevent unbounded database growth on free tiers.
 */
export async function runDailyPostCycle(maxBotPosts = 200): Promise<PostBotRunResult> {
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

  // Pick first unused template, or rotate with edition marker when pool cycles
  let selectedTemplate = DAILY_POST_POOL.find((t) => !existingTitles.has(t.title));
  let finalTitle = selectedTemplate?.title || "";

  if (!selectedTemplate) {
    const idx = currentBotPostCount % DAILY_POST_POOL.length;
    selectedTemplate = DAILY_POST_POOL[idx];
    const dateTag = new Date().toISOString().slice(0, 10);
    let edition = 2;
    finalTitle = `${selectedTemplate.title} (${dateTag})`;
    while (existingTitles.has(finalTitle)) {
      finalTitle = `${selectedTemplate.title} (${dateTag} #${edition++})`;
    }
  }

  const author =
    botByUsername.get(selectedTemplate.authorUsername) ||
    bots[currentBotPostCount % bots.length];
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

  // Notify human subscribers only to avoid bot-to-bot notification clutter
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

  await db.botSchedulerConfig.updateMany({
    where: { id: "default" },
    data: {
      lastPostRunAt: new Date(),
      totalBotPosts: { increment: 1 },
    },
  });

  invalidateCache("posts:");
  invalidateCache("subs:all");
  invalidateCache("tags:all");
  invalidateBm25Index();
  enqueuePostVectorSync(post.id);

  return {
    executed: true,
    postId: post.id,
    title: post.title,
    author: author.username,
    subreddit: subreddit.name,
  };
}
