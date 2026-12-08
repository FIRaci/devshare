import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { fetchLinkPreview } from "../utils/link-preview-helper";
import { getEffectiveMemberState } from "../utils/community-moderation";
import { asyncHandler, validateBody } from "../utils/validate";

const createCommentSchema = z.object({
  content: z.string().min(1),
  postId: z.string().min(1),
  parentId: z.string().optional(),
  attachments: z.array(z.any()).optional(),
});

const voteSchema = z.object({
  type: z.enum(["UP", "DOWN"]),
});

const editCommentSchema = z.object({
  content: z.string().min(1),
  attachments: z.array(z.any()).optional(),
});

export const commentRoutes = Router();

commentRoutes.get(
  "/post/:postId",
  asyncHandler(async (req, res) => {
    const postId = req.params.postId;
    const post = await db.post.findUnique({ where: { id: postId } });
    if (!post) return res.status(404).json({ error: "Post not found" });

    const allComments = await db.comment.findMany({
      where: { postId },
      include: {
        author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
        votes: { select: { type: true, userId: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    const byId = new Map<string, any>();
    for (const c of allComments) {
      byId.set(c.id, { ...c, replies: [] });
    }

    const roots: any[] = [];
    for (const c of allComments) {
      const node = byId.get(c.id);
      if (!c.parentId || !byId.has(c.parentId)) {
        roots.push(node);
        continue;
      }

      const directParent = byId.get(c.parentId);
      let topAncestor = directParent;
      const visited = new Set<string>([c.id]);
      while (topAncestor?.parentId && byId.has(topAncestor.parentId) && !visited.has(topAncestor.id)) {
        visited.add(topAncestor.id);
        topAncestor = byId.get(topAncestor.parentId);
      }

      node.replyToUsername = directParent?.author?.username || null;
      topAncestor.replies.push(node);
    }

    roots.reverse();
    return res.json(roots);
  })
);

commentRoutes.post(
  "/",
  validateBody(createCommentSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const post = await db.post.findUnique({
      where: { id: body.postId },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) return res.status(400).json({ error: "Post not found" });

    const isSubMod =
      userRole === "ADMIN" ||
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod) {
      const mState = await getEffectiveMemberState(post.subredditId, userId);
      if (mState.isBanned) {
        return res.status(403).json({ error: `You are banned from d/${post.subreddit.name}` });
      }
      if (!mState.canComment) {
        return res.status(403).json({
          error: `Commenting is restricted for your account in d/${post.subreddit.name}${mState.reason ? `: ${mState.reason}` : ""}`,
        });
      }
    }

    try {
      let attachments = body.attachments;
      if (attachments !== undefined && Array.isArray(attachments)) {
        attachments = await Promise.all(
          attachments.map(async (att: any) => {
            if (att.type === "LINK" && att.url) {
              const preview = await fetchLinkPreview(att.url).catch(() => null);
              return { ...att, linkPreview: preview };
            }
            return att;
          })
        );
      }

      const comment = await db.comment.create({
        data: {
          content: body.content,
          authorId: userId,
          postId: body.postId,
          parentId: body.parentId ?? null,
          attachments: body.attachments !== undefined ? attachments : undefined,
          mediaUrl: body.attachments !== undefined ? null : undefined,
          mediaType: body.attachments !== undefined ? null : undefined,
        },
        include: {
          author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
          votes: { select: { type: true, userId: true } },
        },
      });

      const notifiedUserIds = new Set<string>([userId]);

      if (body.parentId) {
        const parentComment = await db.comment.findUnique({
          where: { id: body.parentId },
          include: { author: { select: { notifyComments: true } } },
        });
        if (parentComment && !notifiedUserIds.has(parentComment.authorId) && parentComment.author.notifyComments) {
          notifiedUserIds.add(parentComment.authorId);
          await db.notification.create({
            data: {
              type: "REPLY_TO_COMMENT",
              userId: parentComment.authorId,
              actorId: userId,
              postId: body.postId,
              commentId: comment.id,
            },
          });
        }
      } else if (!notifiedUserIds.has(post.authorId)) {
        const postAuthor = await db.user.findUnique({
          where: { id: post.authorId },
          select: { notifyComments: true },
        });
        if (postAuthor?.notifyComments !== false) {
          notifiedUserIds.add(post.authorId);
          await db.notification.create({
            data: {
              type: "COMMENT_ON_POST",
              userId: post.authorId,
              actorId: userId,
              postId: post.id,
              commentId: comment.id,
            },
          });
        }
      }

      // Send @mention notifications for any @username tagged in the comment
      const mentionMatches = Array.from(
        new Set(
          Array.from(String(body.content || "").matchAll(/(?:^|[\s(])@([a-zA-Z0-9_.-]{2,30})/g), (m) => m[1])
        )
      );
      if (mentionMatches.length > 0) {
        const mentionedUsers = await db.user.findMany({
          where: {
            OR: mentionMatches.map((uname) => ({ username: { equals: uname, mode: "insensitive" } })),
          },
          select: { id: true, notifyComments: true },
        });
        const toNotify = mentionedUsers.filter((u) => !notifiedUserIds.has(u.id) && u.notifyComments !== false);
        if (toNotify.length > 0) {
          await db.notification.createMany({
            data: toNotify.map((u) => ({
              type: "REPLY_TO_COMMENT",
              message: "MENTION",
              userId: u.id,
              actorId: userId,
              postId: body.postId,
              commentId: comment.id,
            })),
          });
        }
      }

      return res.json(comment);
    } catch (e) {
      console.error(e);
      return res.status(400).json({ error: "Could not create comment" });
    }
  })
);

commentRoutes.post(
  "/:id/vote",
  validateBody(voteSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const comment = await db.comment.findUnique({
      where: { id },
      include: { post: { include: { subreddit: { include: { moderators: { select: { id: true } } } } } } },
    });
    if (!comment) return res.status(404).json({ error: "Comment not found" });

    const isSubMod =
      userRole === "ADMIN" ||
      comment.post.subreddit.creatorId === userId ||
      comment.post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod) {
      const mState = await getEffectiveMemberState(comment.post.subredditId, userId);
      if (mState.isBanned || !mState.canVote) {
        return res.status(403).json({
          error: `Voting is restricted for your account in d/${comment.post.subreddit.name}`,
        });
      }
    }

    try {
      await db.$transaction(async (tx) => {
        const existing = await tx.vote.findUnique({
          where: { userId_commentId: { userId, commentId: id } },
        });

        if (existing && existing.type === body.type) {
          await tx.vote.delete({ where: { userId_commentId: { userId, commentId: id } } });
          return;
        }

        await tx.vote.upsert({
          where: { userId_commentId: { userId, commentId: id } },
          update: { type: body.type },
          create: { type: body.type, userId, commentId: id },
        });
      });
      return res.json({ action: "voted" });
    } catch {
      return res.status(400).json({ error: "Could not vote" });
    }
  })
);

commentRoutes.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const comment = await db.comment.findUnique({
      where: { id },
      include: { post: { include: { subreddit: { include: { moderators: { select: { id: true } } } } } } },
    });
    if (!comment) return res.status(404).json({ error: "Not found" });

    const isMod = comment.post.subreddit.moderators.some((m) => m.id === userId);
    if (comment.authorId !== userId && userRole !== "ADMIN" && !isMod) {
      return res.status(403).json({ error: "Forbidden" });
    }

    try {
      await db.comment.delete({ where: { id } });
      return res.json({ message: "Deleted" });
    } catch {
      return res.status(500).json({ error: "Failed to delete" });
    }
  })
);

commentRoutes.patch(
  "/:id",
  validateBody(editCommentSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    const id = req.params.id;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const comment = await db.comment.findUnique({ where: { id } });
    if (!comment) return res.status(404).json({ error: "Not found" });
    if (comment.authorId !== userId) return res.status(403).json({ error: "Forbidden" });

    try {
      let attachments = body.attachments;
      if (attachments !== undefined && Array.isArray(attachments)) {
        attachments = await Promise.all(
          attachments.map(async (att: any) => {
            if (att.type === "LINK" && att.url) {
              const preview = await fetchLinkPreview(att.url).catch(() => null);
              return { ...att, linkPreview: preview };
            }
            return att;
          })
        );
      }

      const updated = await db.comment.update({
        where: { id },
        data: {
          content: body.content,
          ...(body.attachments !== undefined
            ? {
                attachments,
                mediaUrl: null,
                mediaType: null,
              }
            : {}),
        },
        include: {
          author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
          votes: { select: { type: true, userId: true } },
        },
      });
      return res.json(updated);
    } catch {
      return res.status(500).json({ error: "Failed to edit" });
    }
  })
);
