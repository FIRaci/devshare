import { db, invalidateCache } from "../db";
import { BOT_REPLY_POOL, CATEGORY_COMMENTS } from "./bot-content-pool";
import { BOT_PERSONA_MAP, ensureBotPersonas } from "./bot-personas";

export interface EngageBotRunResult {
  executed: boolean;
  reason?: string;
  votesCreated: number;
  upVotes: number;
  downVotes: number;
  commentsCreated: number;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Runs one engagement cycle: bots upvote/downvote recent posts based on persona weights,
 * post a category-relevant comment or nested reply, and occasionally vote on a comment.
 */
export async function runEngageCycle(): Promise<EngageBotRunResult> {
  let bots = await db.user.findMany({
    where: { isBot: true },
    select: { id: true, username: true },
  });
  if (bots.length === 0) {
    bots = await ensureBotPersonas();
  }

  const recentPosts = await db.post.findMany({
    take: 25,
    orderBy: { createdAt: "desc" },
    include: {
      author: { select: { id: true, isBot: true } },
      subreddit: { select: { category: true } },
      votes: { select: { userId: true } },
      comments: {
        take: 10,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          authorId: true,
          content: true,
          author: { select: { isBot: true } },
          votes: { select: { userId: true } },
        },
      },
    },
  });

  if (recentPosts.length === 0) {
    return {
      executed: false,
      reason: "No posts available to engage with",
      votesCreated: 0,
      upVotes: 0,
      downVotes: 0,
      commentsCreated: 0,
    };
  }

  let votesCreated = 0;
  let upVotes = 0;
  let downVotes = 0;
  let commentsCreated = 0;

  // 1. Cast 2 weighted UP or DOWN votes across unvoted (bot, post) pairs
  const candidateVotePairs: Array<{ bot: (typeof bots)[number]; post: (typeof recentPosts)[number] }> = [];
  for (const post of recentPosts) {
    const votedSet = new Set(post.votes.map((v) => v.userId));
    for (const bot of bots) {
      if (bot.id !== post.authorId && !votedSet.has(bot.id)) {
        candidateVotePairs.push({ bot, post });
      }
    }
  }

  const voteBudget = Math.min(2, candidateVotePairs.length);
  for (let i = 0; i < voteBudget; i++) {
    const pickIdx = Math.floor(Math.random() * candidateVotePairs.length);
    const { bot, post } = candidateVotePairs.splice(pickIdx, 1)[0];
    const upWeight = BOT_PERSONA_MAP.get(bot.username)?.upVoteWeight ?? 0.78;
    const voteType: "UP" | "DOWN" = Math.random() < upWeight ? "UP" : "DOWN";

    await db.$transaction(async (tx) => {
      await tx.vote.upsert({
        where: { userId_postId: { userId: bot.id, postId: post.id } },
        update: { type: voteType },
        create: { type: voteType, userId: bot.id, postId: post.id },
      });
      await tx.user.update({
        where: { id: post.authorId },
        data: { karma: { increment: voteType === "UP" ? 1 : -1 } },
      });
    });

    if (voteType === "UP" && !post.author.isBot) {
      const existingNotif = await db.notification.findFirst({
        where: { userId: post.authorId, actorId: bot.id, postId: post.id, type: "POST_UPVOTED" },
      });
      if (!existingNotif) {
        await db.notification.create({
          data: {
            type: "POST_UPVOTED",
            userId: post.authorId,
            actorId: bot.id,
            postId: post.id,
            message: post.title.slice(0, 80),
          },
        });
      }
    }

    votesCreated++;
    if (voteType === "UP") upVotes++;
    else downVotes++;
  }

  // 2. Create 1 context-aware comment or nested reply on a recent post
  const targetPost = pickRandom(recentPosts);
  const eligibleCommentBots = bots.filter((b) => b.id !== targetPost.authorId);
  const commentBot = pickRandom(eligibleCommentBots.length > 0 ? eligibleCommentBots : bots);

  const existingContents = new Set(targetPost.comments.map((c) => c.content));
  const replyCandidates = targetPost.comments.filter((c) => c.authorId !== commentBot.id);
  const shouldReply = replyCandidates.length > 0 && Math.random() < 0.35;

  if (shouldReply) {
    const parent = pickRandom(replyCandidates);
    const unusedReplies = BOT_REPLY_POOL.filter((r) => !existingContents.has(r));
    const replyContent = unusedReplies.length > 0 ? pickRandom(unusedReplies) : pickRandom(BOT_REPLY_POOL);

    const created = await db.comment.create({
      data: {
        postId: targetPost.id,
        authorId: commentBot.id,
        parentId: parent.id,
        content: replyContent,
      },
    });
    commentsCreated++;

    if (!parent.author.isBot && parent.authorId !== commentBot.id) {
      await db.notification.create({
        data: {
          type: "REPLY_TO_COMMENT",
          userId: parent.authorId,
          actorId: commentBot.id,
          postId: targetPost.id,
          commentId: created.id,
        },
      });
    }
  } else {
    const cat = targetPost.subreddit?.category || "general";
    const pool = CATEGORY_COMMENTS[cat] || CATEGORY_COMMENTS.general;
    const unused = pool.filter((txt) => !existingContents.has(txt));
    const commentText = unused.length > 0 ? pickRandom(unused) : pickRandom(CATEGORY_COMMENTS.general);

    const created = await db.comment.create({
      data: {
        postId: targetPost.id,
        authorId: commentBot.id,
        content: commentText,
      },
    });
    commentsCreated++;

    if (!targetPost.author.isBot && targetPost.authorId !== commentBot.id) {
      await db.notification.create({
        data: {
          type: "COMMENT_ON_POST",
          userId: targetPost.authorId,
          actorId: commentBot.id,
          postId: targetPost.id,
          commentId: created.id,
        },
      });
    }
  }

  // 3. Optionally upvote/downvote an existing comment on the target post
  const unvotedComment = targetPost.comments.find(
    (c) => c.authorId !== commentBot.id && !c.votes.some((v) => v.userId === commentBot.id)
  );
  if (unvotedComment && Math.random() < 0.45) {
    const upWeight = BOT_PERSONA_MAP.get(commentBot.username)?.upVoteWeight ?? 0.78;
    const cVoteType: "UP" | "DOWN" = Math.random() < upWeight ? "UP" : "DOWN";

    await db.$transaction(async (tx) => {
      await tx.vote.upsert({
        where: { userId_commentId: { userId: commentBot.id, commentId: unvotedComment.id } },
        update: { type: cVoteType },
        create: { type: cVoteType, userId: commentBot.id, commentId: unvotedComment.id },
      });
      await tx.user.update({
        where: { id: unvotedComment.authorId },
        data: { karma: { increment: cVoteType === "UP" ? 1 : -1 } },
      });
    });

    votesCreated++;
    if (cVoteType === "UP") upVotes++;
    else downVotes++;
  }

  await db.botSchedulerConfig.updateMany({
    where: { id: "default" },
    data: {
      lastEngageRunAt: new Date(),
      totalBotComments: { increment: commentsCreated },
      totalBotVotes: { increment: votesCreated },
    },
  });

  if (votesCreated > 0 || commentsCreated > 0) {
    invalidateCache("posts:");
  }

  return {
    executed: true,
    votesCreated,
    upVotes,
    downVotes,
    commentsCreated,
  };
}
