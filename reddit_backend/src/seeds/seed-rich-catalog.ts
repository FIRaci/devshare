import { db } from "../db";
import { normalizeTags, sanitizeCategory } from "../utils/tag-helper";
import { RICH_COMMUNITIES } from "./rich-communities-data";
import { RICH_POSTS_PART_1, type SeedPostSpec } from "./rich-posts-part1";
import { RICH_POSTS_PART_2 } from "./rich-posts-part2";
import { STARTER_COMMENT_THREADS } from "./rich-engagement-data";
import { TECH_NEWS_POST_POOL } from "../bots/bot-tech-news-pool";

const TECH_SEED_POSTS: SeedPostSpec[] = TECH_NEWS_POST_POOL.slice(0, 8).map((t, idx) => ({
  title: t.title,
  sub: t.sub,
  authorUsername: t.authorUsername,
  tags: t.tags,
  hoursAgo: idx + 1,
  content: t.content,
  voteMix: [Math.max(4, 11 - idx), idx % 2],
}));

const ALL_SEED_POSTS: SeedPostSpec[] = [...TECH_SEED_POSTS, ...RICH_POSTS_PART_1, ...RICH_POSTS_PART_2];

/**
 * Recomputes User.karma for seeded bot/admin accounts from net UP (+1) / DOWN (-1) votes
 * across all posts and comments they authored.
 */
export async function syncAuthorKarma(userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;

  const [postVotes, commentVotes] = await Promise.all([
    db.vote.findMany({
      where: { post: { authorId: { in: userIds } } },
      select: { type: true, post: { select: { authorId: true } } },
    }),
    db.vote.findMany({
      where: { comment: { authorId: { in: userIds } } },
      select: { type: true, comment: { select: { authorId: true } } },
    }),
  ]);

  const totals = new Map<string, number>(userIds.map((id) => [id, 0]));
  for (const v of postVotes) {
    const ownerId = v.post?.authorId;
    if (ownerId && totals.has(ownerId)) {
      totals.set(ownerId, (totals.get(ownerId) || 0) + (v.type === "UP" ? 1 : -1));
    }
  }
  for (const v of commentVotes) {
    const ownerId = v.comment?.authorId;
    if (ownerId && totals.has(ownerId)) {
      totals.set(ownerId, (totals.get(ownerId) || 0) + (v.type === "UP" ? 1 : -1));
    }
  }

  await Promise.all(
    Array.from(totals.entries()).map(([id, karma]) =>
      db.user.update({ where: { id }, data: { karma } })
    )
  );
}

/**
 * Seeds communities, bot subscriptions, 26 rich posts, starter comments,
 * nested replies, and UP/DOWN votes idempotently.
 */
export async function seedRichCatalog(
  adminUserId: string,
  botUsers: Array<{ id: string; username: string }>
): Promise<void> {
  const userByName = new Map<string, string>(botUsers.map((u) => [u.username, u.id]));
  const botIds = botUsers.map((u) => u.id);

  // 1. Upsert all 8 communities
  const subRecords = await Promise.all(
    RICH_COMMUNITIES.map((c) => {
      const creatorId = (c.creatorUsername && userByName.get(c.creatorUsername)) || adminUserId;
      return db.subreddit.upsert({
        where: { name: c.name },
        update: { category: sanitizeCategory(c.category) },
        create: {
          name: c.name,
          description: c.description,
          category: sanitizeCategory(c.category),
          tags: normalizeTags(c.tags),
          creatorId,
          moderators: { connect: { id: creatorId } },
        },
      });
    })
  );
  const subByName = new Map(subRecords.map((s) => [s.name, s.id]));

  // 2. Ensure admin + bot accounts subscribe to starter communities (skipDuplicates)
  const subRows: Array<{ userId: string; subredditId: string }> = [];
  for (const s of subRecords) {
    subRows.push({ userId: adminUserId, subredditId: s.id });
    for (const botId of botIds) {
      subRows.push({ userId: botId, subredditId: s.id });
    }
  }
  await db.subscription.createMany({ data: subRows, skipDuplicates: true });

  // 3. Seed 26 posts idempotently by (title, subredditId)
  const existingPosts = await db.post.findMany({
    select: { id: true, title: true, subredditId: true, tags: true },
  });
  const postMap = new Map<string, { id: string; tags: string[] }>();
  for (const p of existingPosts) {
    postMap.set(`${p.subredditId}::${p.title}`, { id: p.id, tags: p.tags });
  }

  const now = Date.now();
  for (const spec of ALL_SEED_POSTS) {
    const subredditId = subByName.get(spec.sub);
    if (!subredditId) continue;

    const key = `${subredditId}::${spec.title}`;
    let postId = postMap.get(key)?.id;
    const authorId = (spec.authorUsername && userByName.get(spec.authorUsername)) || adminUserId;
    const cleanTags = normalizeTags(spec.tags);

    if (!postId) {
      const createdAt = new Date(now - spec.hoursAgo * 3_600_000);
      const created = await db.post.create({
        data: {
          title: spec.title,
          content: spec.content,
          tags: cleanTags,
          authorId,
          subredditId,
          createdAt,
        },
      });
      postId = created.id;
      postMap.set(key, { id: postId, tags: cleanTags });

      // Seed initial UP and DOWN votes for newly created post
      const [upCount, downCount] = spec.voteMix || [4, 0];
      const voters = botIds.filter((id) => id !== authorId);
      const voteData: Array<{ userId: string; postId: string; type: "UP" | "DOWN" }> = [];
      let cursor = 0;
      for (let i = 0; i < upCount && cursor < voters.length; i++, cursor++) {
        voteData.push({ userId: voters[cursor], postId, type: "UP" });
      }
      for (let i = 0; i < downCount && cursor < voters.length; i++, cursor++) {
        voteData.push({ userId: voters[cursor], postId, type: "DOWN" });
      }
      if (voteData.length > 0) {
        await db.vote.createMany({ data: voteData, skipDuplicates: true });
      }
    } else if (!postMap.get(key)?.tags?.length && cleanTags.length) {
      await db.post.update({ where: { id: postId }, data: { tags: cleanTags } });
    }
  }

  // 4. Seed starter comment threads idempotently (skip posts that already have comments)
  const postsWithComments = new Set(
    (await db.comment.findMany({ select: { postId: true }, distinct: ["postId"] })).map(
      (c) => c.postId
    )
  );
  const titleToPostId = new Map<string, string>();
  for (const p of await db.post.findMany({ select: { id: true, title: true } })) {
    titleToPostId.set(p.title, p.id);
  }

  for (const thread of STARTER_COMMENT_THREADS) {
    const postId = titleToPostId.get(thread.postTitle);
    const authorId = userByName.get(thread.authorUsername) || botIds[0] || adminUserId;
    if (!postId || postsWithComments.has(postId)) continue;

    const rootComment = await db.comment.create({
      data: {
        postId,
        authorId,
        content: thread.content,
      },
    });

    if (thread.votes?.length) {
      const commentVoteRows = thread.votes
        .map((v) => {
          const uid = userByName.get(v.username);
          return uid ? { userId: uid, commentId: rootComment.id, type: v.type } : null;
        })
        .filter(Boolean) as Array<{ userId: string; commentId: string; type: "UP" | "DOWN" }>;

      if (commentVoteRows.length > 0) {
        await db.vote.createMany({ data: commentVoteRows, skipDuplicates: true });
      }
    }

    if (thread.replies?.length) {
      for (const reply of thread.replies) {
        const replyAuthorId = userByName.get(reply.authorUsername) || botIds[1] || adminUserId;
        await db.comment.create({
          data: {
            postId,
            parentId: rootComment.id,
            authorId: replyAuthorId,
            content: reply.content,
          },
        });
      }
    }
  }

  await syncAuthorKarma([adminUserId, ...botIds]);
}
