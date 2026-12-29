import { Router } from "express";
import { z } from "zod";
import { db, getCached, setCache, invalidateCache } from "../db";
import { normalizeTags, sanitizeCategory } from "../utils/tag-helper";
import { invalidateBm25Index } from "../utils/bm25-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { getEffectiveMemberState, isSubAdmin } from "../utils/community-moderation";
import { isPrismaNotFound, transferSubredditOwnership } from "../utils/community-ownership";
import { asyncHandler, validateBody } from "../utils/validate";
import { communityMemberRoutes } from "./community-members";
import {
  communityRecruitmentRoutes,
  sanitizeJoinQuestions,
  sanitizeRules,
} from "./community-recruitment";

const updateSubSchema = z.object({
  description: z.string().max(500).optional(),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  requirePostApproval: z.boolean().optional(),
  isPrivate: z.boolean().optional(),
  joinPolicy: z.enum(["OPEN", "APPROVAL_REQUIRED"]).optional(),
  rules: z.array(z.any()).optional(),
  joinQuestions: z.array(z.string()).optional(),
  expectedUpdatedAt: z.string().optional(),
});

const createSubSchema = z.object({
  name: z.string().min(3).max(21),
  description: z.string().optional(),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  requirePostApproval: z.boolean().optional(),
  isPrivate: z.boolean().optional(),
  joinPolicy: z.enum(["OPEN", "APPROVAL_REQUIRED"]).optional(),
  rules: z.array(z.any()).optional(),
  joinQuestions: z.array(z.string()).optional(),
  expectedUpdatedAt: z.string().optional(),
});

const moderatePostSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
});

const addModSchema = z.object({
  userId: z.string().min(1),
});

const joinSubSchema = z
  .object({
    rulesAccepted: z.boolean().optional(),
    cancelRequest: z.boolean().optional(),
    leave: z.boolean().optional(),
    answers: z
      .array(
        z.object({
          question: z.string(),
          answer: z.string(),
        })
      )
      .optional(),
  })
  .optional();

export const subredditRoutes = Router();

subredditRoutes.use(communityMemberRoutes);
subredditRoutes.use(communityRecruitmentRoutes);

subredditRoutes.get(
  "/",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) {
      const cached = getCached<any>("subs:public");
      if (cached) return res.json(cached);
      const pubData = await db.subreddit.findMany({
        where: { isPrivate: false },
        include: {
          _count: { select: { posts: { where: { status: "APPROVED" } }, subscribers: true } },
          creator: { select: { id: true, username: true } },
          moderators: { select: { id: true } },
        },
        orderBy: { posts: { _count: "desc" } },
      });
      setCache("subs:public", pubData, 20000);
      return res.json(pubData);
    }

    const where =
      userRole === "ADMIN"
        ? {}
        : {
            OR: [
              { isPrivate: false },
              { creatorId: userId },
              { moderators: { some: { id: userId } } },
              { subscribers: { some: { userId } } },
            ],
          };

    const list = await db.subreddit.findMany({
      where,
      include: {
        _count: { select: { posts: { where: { status: "APPROVED" } }, subscribers: true } },
        creator: { select: { id: true, username: true } },
        moderators: { select: { id: true } },
      },
      orderBy: { posts: { _count: "desc" } },
    });
    return res.json(list);
  })
);

subredditRoutes.get(
  "/favorites",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.json([]);
    const rows = await db.communityFavorite.findMany({
      where: { userId },
      select: { subredditId: true, subreddit: { select: { name: true } } },
    });
    return res.json(rows.map((r) => ({ subredditId: r.subredditId, name: r.subreddit.name })));
  })
);

subredditRoutes.get(
  "/:name",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const subreddit = await db.subreddit.findUnique({
      where: { name: req.params.name },
      include: {
        _count: { select: { posts: { where: { status: "APPROVED" } }, subscribers: true } },
        creator: { select: { id: true, username: true } },
        moderators: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
        posts: {
          where: { status: "APPROVED" },
          include: {
            author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
            subreddit: { include: { creator: { select: { id: true, username: true } }, moderators: { select: { id: true } } } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } },
            _count: { select: { comments: true, votes: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!subreddit) return res.status(404).json({ error: "Subreddit not found" });

    if (subreddit.isPrivate) {
      let isSub = false;
      if (userId) {
        const subRow = await db.subscription.findUnique({
          where: { userId_subredditId: { userId, subredditId: subreddit.id } },
        });
        isSub = Boolean(subRow);
      }
      const hasAccess =
        Boolean(userId) &&
        (userRole === "ADMIN" ||
          subreddit.creatorId === userId ||
          subreddit.moderators.some((m) => m.id === userId) ||
          isSub);
      if (!hasAccess) {
        return res.json({ ...subreddit, posts: [], accessDenied: true });
      }
    }
    return res.json(subreddit);
  })
);

subredditRoutes.get(
  "/:name/moderators",
  asyncHandler(async (req, res) => {
    const sub = await db.subreddit.findUnique({
      where: { name: req.params.name },
      include: { moderators: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    return res.json(sub.moderators);
  })
);

subredditRoutes.patch(
  "/:name",
  validateBody(updateSubSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({ where: { name: req.params.name } });
    if (!sub) return res.status(404).json({ error: "Not found" });
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      return res.status(403).json({ error: "Only the creator or an admin can update community settings" });
    }
    if (req.body.expectedUpdatedAt && sub.updatedAt.toISOString() !== req.body.expectedUpdatedAt) {
      return res.status(409).json({
        error: "Community settings were updated by someone else while you were editing. Please refresh.",
      });
    }

    try {
      const body = req.body;
      const updated = await db.subreddit.update({
        where: { id: sub.id },
        data: {
          description: body.description !== undefined ? body.description : undefined,
          category: body.category !== undefined ? sanitizeCategory(body.category) : undefined,
          tags: body.tags !== undefined ? normalizeTags(body.tags) : undefined,
          requirePostApproval: body.requirePostApproval !== undefined ? body.requirePostApproval : undefined,
          isPrivate: body.isPrivate !== undefined ? body.isPrivate : undefined,
          joinPolicy: body.joinPolicy !== undefined ? body.joinPolicy : undefined,
          rules: body.rules !== undefined ? sanitizeRules(body.rules) : undefined,
          joinQuestions: body.joinQuestions !== undefined ? sanitizeJoinQuestions(body.joinQuestions) : undefined,
        },
      });
      invalidateCache("subs:");
      invalidateCache("tags:");
      invalidateCache("posts:");
      invalidateBm25Index();
      return res.json(updated);
    } catch (err) {
      if (isPrismaNotFound(err)) {
        return res.status(404).json({ error: "Community was deleted and no longer exists" });
      }
      return res.status(500).json({ error: "Failed to update community" });
    }
  })
);

subredditRoutes.post(
  "/",
  validateBody(createSubSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    try {
      const body = req.body;
      const cleanName = body.name.trim();
      const dupSub = await db.subreddit.findFirst({
        where: { name: { equals: cleanName, mode: "insensitive" } },
        select: { id: true },
      });
      if (dupSub) {
        return res.status(409).json({ error: "A community with this name already exists" });
      }

      const subreddit = await db.subreddit.create({
        data: {
          name: cleanName,
          description: body.description,
          category: sanitizeCategory(body.category),
          tags: normalizeTags(body.tags),
          requirePostApproval: Boolean(body.requirePostApproval),
          isPrivate: Boolean(body.isPrivate),
          joinPolicy: body.joinPolicy === "APPROVAL_REQUIRED" ? "APPROVAL_REQUIRED" : "OPEN",
          rules: body.rules !== undefined ? sanitizeRules(body.rules) : [],
          joinQuestions: body.joinQuestions !== undefined ? sanitizeJoinQuestions(body.joinQuestions) : [],
          creatorId: userId,
          moderators: { connect: { id: userId } },
        },
      });

      await db.subscription.create({
        data: { userId, subredditId: subreddit.id },
      });

      invalidateCache("subs:");
      invalidateCache("tags:");
      return res.json(subreddit);
    } catch {
      return res.status(400).json({ error: "Subreddit already exists or invalid" });
    }
  })
);

subredditRoutes.get(
  "/:name/pending-posts",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({
      where: { name: req.params.name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) {
      return res.status(403).json({ error: "Forbidden: Community moderator or admin required" });
    }

    const posts = await db.post.findMany({
      where: { subredditId: sub.id, status: "PENDING" },
      include: {
        author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
        subreddit: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(posts);
  })
);

subredditRoutes.post(
  "/:name/posts/:postId/moderate",
  validateBody(moderatePostSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, postId } = req.params;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) {
      return res.status(403).json({ error: "Forbidden: Community moderator or admin required" });
    }

    const post = await db.post.findFirst({ where: { id: postId, subredditId: sub.id } });
    if (!post) return res.status(404).json({ error: "Post was deleted by the author" });
    if (post.status !== "PENDING") {
      return res.status(409).json({
        error: `Post was already ${post.status.toLowerCase()} by another moderator`,
        alreadyModerated: true,
      });
    }

    const nextStatus = req.body.action === "APPROVE" ? "APPROVED" : "REJECTED";

    if (nextStatus === "APPROVED") {
      const authorStillMember = await db.subscription.findUnique({
        where: { userId_subredditId: { userId: post.authorId, subredditId: sub.id } },
      });
      const authorIsSubAdmin = sub.creatorId === post.authorId || sub.moderators.some((m) => m.id === post.authorId);
      if (!authorStillMember && !authorIsSubAdmin) {
        await db.post.deleteMany({ where: { id: post.id, status: "PENDING" } });
        invalidateCache("posts:");
        return res.status(409).json({
          error: "Author already left this community; pending post has been removed",
          authorLeft: true,
        });
      }
    }

    const claim = await db.post.updateMany({
      where: { id: post.id, status: "PENDING" },
      data: { status: nextStatus },
    });
    if (claim.count === 0) {
      const current = await db.post.findUnique({ where: { id: post.id }, select: { status: true } });
      if (!current) {
        return res.status(404).json({ error: "Post was deleted by the author" });
      }
      return res.status(409).json({
        error: `Post was already ${current.status.toLowerCase()} by another moderator`,
        alreadyModerated: true,
      });
    }

    const updated = await db.post.findUnique({ where: { id: post.id } });

    if (post.authorId !== userId) {
      await db.notification.create({
        data: {
          type: nextStatus === "APPROVED" ? "POST_APPROVED" : "POST_REJECTED",
          userId: post.authorId,
          actorId: userId,
          postId: post.id,
          subredditId: sub.id,
          message: post.title.slice(0, 80),
        },
      });
    }

    if (nextStatus === "APPROVED") {
      const subscribers = await db.subscription.findMany({
        where: { subredditId: sub.id, userId: { notIn: [userId, post.authorId] }, user: { notifyPosts: true } },
        select: { userId: true },
      });
      if (subscribers.length > 0) {
        await db.notification.createMany({
          data: subscribers.map((s) => ({
            type: "POST_IN_SUBREDDIT",
            userId: s.userId,
            actorId: post.authorId,
            postId: post.id,
            subredditId: sub.id,
          })),
        });
      }
      invalidateCache("posts:");
      invalidateCache("subs:");
      invalidateCache("tags:");
      invalidateBm25Index();
      enqueuePostVectorSync(post.id);
    }

    return res.json(updated);
  })
);

subredditRoutes.post(
  "/:name/moderators",
  validateBody(addModSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({ where: { name: req.params.name }, include: { creator: true } });
    if (!sub) return res.status(404).json({ error: "Not found" });
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      return res.status(403).json({ error: "Only the creator or an admin can add moderators" });
    }
    const target = await db.user.findUnique({ where: { id: req.body.userId } });
    if (!target) return res.status(404).json({ error: "User not found" });

    try {
      await db.$transaction(async (tx) => {
        await tx.subreddit.update({
          where: { id: sub.id },
          data: { moderators: { connect: { id: target.id } } },
        });
        await tx.subscription.upsert({
          where: { userId_subredditId: { userId: target.id, subredditId: sub.id } },
          update: {},
          create: { userId: target.id, subredditId: sub.id },
        });
      });
      invalidateCache("subs:");
      return res.json({ message: `u/${target.username} added as moderator` });
    } catch {
      return res.status(500).json({ error: "Failed to add moderator" });
    }
  })
);

subredditRoutes.delete(
  "/:name/moderators/:userId",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, userId: targetId } = req.params;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) return res.status(404).json({ error: "Not found" });
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      return res.status(403).json({ error: "Only the creator or an admin can remove moderators" });
    }
    if (targetId === sub.creatorId) {
      return res.status(400).json({ error: "Cannot remove the creator as moderator" });
    }

    try {
      await db.subreddit.update({
        where: { id: sub.id },
        data: { moderators: { disconnect: { id: targetId } } },
      });
      invalidateCache("subs:");
      return res.json({ message: "Moderator removed" });
    } catch {
      return res.status(500).json({ error: "Failed to remove moderator" });
    }
  })
);

subredditRoutes.delete(
  "/:name",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const name = req.params.name;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) return res.status(404).json({ error: "Not found" });
    if (userRole !== "ADMIN" && sub.creatorId !== userId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    try {
      const del = await db.$transaction(async (tx) => {
        await tx.post.deleteMany({ where: { subredditId: sub.id } });
        await tx.report.updateMany({
          where: { targetId: sub.id, type: "SUBREDDIT", resolved: false },
          data: { resolved: true },
        });
        return tx.subreddit.deleteMany({ where: { id: sub.id } });
      });
      if (del.count === 0) {
        return res.status(404).json({ error: "Community was already deleted", alreadyDeleted: true });
      }
      invalidateCache("subs:");
      invalidateCache("posts:");
      invalidateCache("tags:");
      return res.json({ success: true });
    } catch (e) {
      if (isPrismaNotFound(e)) {
        return res.status(404).json({ error: "Community was already deleted", alreadyDeleted: true });
      }
      console.error(e);
      return res.status(500).json({ error: "Failed to delete" });
    }
  })
);

subredditRoutes.post(
  "/:name/join",
  validateBody(joinSubSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const name = req.params.name;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Not found" });

    try {
      const existing = await db.subscription.findUnique({
        where: { userId_subredditId: { userId, subredditId: sub.id } },
      });

      if (existing) {
        if (body?.leave) {
          let ownershipTransferred = false;
          await db.$transaction(async (tx) => {
            await tx.post.deleteMany({
              where: { subredditId: sub.id, authorId: userId, status: "PENDING" },
            });
            await tx.subscription.deleteMany({
              where: { userId, subredditId: sub.id },
            });

            if (sub.creatorId === userId) {
              const transfer = await transferSubredditOwnership(tx, sub.id, userId, "CREATOR_LEFT");
              ownershipTransferred = Boolean(transfer.newOwnerId);
            } else if (sub.moderators.some((m) => m.id === userId)) {
              await tx.subreddit.update({
                where: { id: sub.id },
                data: { moderators: { disconnect: { id: userId } } },
              });
            }
          });
          invalidateCache("subs:");
          invalidateCache("posts:");
          return res.json({ action: "left", ownershipTransferred });
        }
        // Already a member (e.g. approved via join request while the client
        // still had a stale snapshot): join must be idempotent, not a toggle-off
        return res.json({ action: "joined" });
      }

      const memberState = await getEffectiveMemberState(sub.id, userId);
      if (memberState.isBanned) {
        return res.status(403).json({
          error: `You are banned from d/${sub.name}${memberState.reason ? `: ${memberState.reason}` : ""}`,
        });
      }

      if (body?.cancelRequest) {
        await db.communityJoinRequest.deleteMany({
          where: { subredditId: sub.id, userId, status: "PENDING" },
        });
        return res.json({ action: "cancelled" });
      }

      const canBypass = isSubAdmin(sub, userId, userRole);
      const subRules = Array.isArray(sub.rules) ? sub.rules : [];
      const questions = Array.isArray(sub.joinQuestions) ? sub.joinQuestions : [];

      if (!canBypass) {
        if (subRules.length > 0 && !body?.rulesAccepted) {
          return res.status(400).json({ error: "You must read and accept the community rules before joining" });
        }

        if (questions.length > 0) {
          const providedAnswers = Array.isArray(body?.answers) ? body.answers : [];
          for (let i = 0; i < questions.length; i++) {
            const ans = String(providedAnswers[i]?.answer || "").trim();
            if (!ans) {
              return res.status(400).json({ error: `Please answer question ${i + 1}: ${questions[i]}` });
            }
          }
        }

        if (sub.joinPolicy === "APPROVAL_REQUIRED") {
          const structuredAnswers = questions.map((q, i) => ({
            question: q,
            answer: String(body?.answers?.[i]?.answer || "").trim(),
          }));

          await db.communityJoinRequest.upsert({
            where: { subredditId_userId: { subredditId: sub.id, userId } },
            create: {
              subredditId: sub.id,
              userId,
              status: "PENDING",
              answers: structuredAnswers,
              rulesAccepted: Boolean(body?.rulesAccepted),
            },
            update: {
              status: "PENDING",
              answers: structuredAnswers,
              rulesAccepted: Boolean(body?.rulesAccepted),
              reviewedAt: null,
              reviewedById: null,
              note: null,
            },
          });

          const modIds = Array.from(
            new Set(
              [sub.creatorId, ...sub.moderators.map((m) => m.id)].filter(
                (id): id is string => Boolean(id) && id !== userId
              )
            )
          );
          if (modIds.length > 0) {
            await db.notification.createMany({
              data: modIds.map((rid) => ({
                type: "JOIN_REQUEST_RECEIVED",
                userId: rid,
                actorId: userId,
                subredditId: sub.id,
                message: `Applied to join d/${sub.name}`,
              })),
            });
          }

          return res.json({ action: "requested", status: "PENDING" });
        }
      }

      await db.subscription.create({
        data: { userId, subredditId: sub.id },
      });
      invalidateCache("subs:");
      return res.json({ action: "joined" });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "Could not change subscription status" });
    }
  })
);

subredditRoutes.post(
  "/:name/favorite",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const sub = await db.subreddit.findUnique({ where: { name: req.params.name } });
    if (!sub) return res.status(404).json({ error: "Not found" });

    try {
      const existing = await db.communityFavorite.findUnique({
        where: { userId_subredditId: { userId, subredditId: sub.id } },
      });

      if (existing) {
        await db.communityFavorite.delete({
          where: { userId_subredditId: { userId, subredditId: sub.id } },
        });
        return res.json({ action: "unfavorited", subredditId: sub.id, name: sub.name });
      }

      await db.communityFavorite.create({
        data: { userId, subredditId: sub.id },
      });
      return res.json({ action: "favorited", subredditId: sub.id, name: sub.name });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "Could not change favorite status" });
    }
  })
);
