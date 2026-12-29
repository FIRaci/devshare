import { Router } from "express";
import { z } from "zod";
import { db, getCached, setCache, invalidateCache } from "../db";
import { searchPostIdsHybrid } from "../utils/hybrid-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { invalidateBm25Index } from "../utils/bm25-search";
import { fetchLinkPreview } from "../utils/link-preview-helper";
import { normalizeTag, normalizeTags } from "../utils/tag-helper";
import { getEffectiveMemberState } from "../utils/community-moderation";
import { isPrismaFkError, isPrismaNotFound } from "../utils/community-ownership";
import { asyncHandler, validateBody } from "../utils/validate";

const createPostSchema = z.object({
  title: z.string().min(1),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
  subredditId: z.string().min(1),
  mediaUrl: z.string().optional(),
  mediaType: z.string().optional(),
  linkUrl: z.string().optional(),
  attachments: z.array(z.any()).optional(),
});

const votePostSchema = z.object({
  type: z.enum(["UP", "DOWN"]),
});

const editPostSchema = z.object({
  title: z.string().min(1).optional(),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
  attachments: z.array(z.any()).optional(),
  subredditId: z.string().optional(),
  expectedUpdatedAt: z.string().optional(),
});

const noteSchema = z.object({
  communityNote: z.string(),
});

export const postRoutes = Router();

postRoutes.get(
  "/tags",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) {
      const cached = getCached<any>("tags:public");
      if (cached) return res.json(cached);
    }

    const subWhere =
      userRole === "ADMIN"
        ? {}
        : userId
          ? {
              OR: [
                { isPrivate: false },
                { creatorId: userId },
                { moderators: { some: { id: userId } } },
                { subscribers: { some: { userId } } },
              ],
            }
          : { isPrivate: false };

    const [posts, subs] = await Promise.all([
      db.post.findMany({ where: { status: "APPROVED", subreddit: subWhere }, select: { tags: true, createdAt: true } }),
      db.subreddit.findMany({ where: subWhere, select: { tags: true, createdAt: true } }),
    ]);

    const counts = new Map<string, { tag: string; postCount: number; communityCount: number; latestAt: string }>();
    const bumpTag = (raw: string, field: "postCount" | "communityCount", createdAt: Date) => {
      const tag = normalizeTag(raw);
      if (!tag) return;
      const ts = createdAt.toISOString();
      const entry = counts.get(tag) || { tag, postCount: 0, communityCount: 0, latestAt: ts };
      entry[field] += 1;
      if (ts > entry.latestAt) entry.latestAt = ts;
      counts.set(tag, entry);
    };

    for (const p of posts) {
      for (const raw of p.tags || []) bumpTag(raw, "postCount", p.createdAt);
    }
    for (const s of subs) {
      for (const raw of s.tags || []) bumpTag(raw, "communityCount", s.createdAt);
    }

    const list = Array.from(counts.values()).sort(
      (a, b) => b.postCount + b.communityCount - (a.postCount + a.communityCount) || b.postCount - a.postCount
    );
    if (!userId) setCache("tags:public", list, 15000);
    return res.json(list);
  })
);

postRoutes.get(
  "/",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const sort = typeof req.query.sort === "string" ? req.query.sort : "new";
    const order = (req.query.order === "asc" ? "asc" : "desc") as "asc" | "desc";
    const q = (typeof req.query.q === "string" ? req.query.q : "").trim();
    const subreddit = (typeof req.query.subreddit === "string" ? req.query.subreddit : "").trim();
    const tag = normalizeTag(typeof req.query.tag === "string" ? req.query.tag : "");

    if (!userId) {
      const cacheKey = `posts:pub:${subreddit || "all"}:${tag || "all"}:${sort}:${order}:${q}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);
    }

    let visiblePrivateSubIds = new Set<string>();
    if (userId && userRole !== "ADMIN") {
      const visiblePriv = await db.subreddit.findMany({
        where: {
          isPrivate: true,
          OR: [
            { creatorId: userId },
            { moderators: { some: { id: userId } } },
            { subscribers: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      visiblePrivateSubIds = new Set(visiblePriv.map((s) => s.id));
    }

    const subFilter =
      userRole === "ADMIN"
        ? subreddit
          ? { name: subreddit }
          : undefined
        : {
            ...(subreddit ? { name: subreddit } : {}),
            ...(userId
              ? {
                  OR: [
                    { isPrivate: false },
                    ...(visiblePrivateSubIds.size > 0 ? [{ id: { in: Array.from(visiblePrivateSubIds) } }] : []),
                  ],
                }
              : { isPrivate: false }),
          };

    const where: any = { status: "APPROVED" };
    if (subFilter) where.subreddit = subFilter;
    if (tag) where.tags = { has: tag };

    let posts: any[] = [];
    if (q) {
      const ranked = await searchPostIdsHybrid(q, {
        subreddit,
        tag,
        visiblePrivateSubIds,
        includeAllPrivate: userRole === "ADMIN",
      });
      if (ranked.length > 0) {
        const rankedIds = ranked.map((r) => r.postId);
        const rankOrder = new Map(rankedIds.map((id, idx) => [id, idx]));
        const fetched = await db.post.findMany({
          where: { id: { in: rankedIds }, status: "APPROVED", ...(subFilter ? { subreddit: subFilter } : {}) },
          include: {
            author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
            subreddit: { include: { creator: { select: { id: true, username: true } } } },
            _count: { select: { comments: true, votes: true } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } },
          },
        });
        fetched.sort((a, b) => (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999));
        posts = fetched;
      }
      if (!userId) {
        const cacheKey = `posts:pub:${subreddit || "all"}:${tag || "all"}:${sort}:${order}:${q}`;
        setCache(cacheKey, posts, 8000);
      }
      return res.json(posts);
    }

    posts = await db.post.findMany({
      where,
      include: {
        author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
        subreddit: { include: { creator: { select: { id: true, username: true } } } },
        _count: { select: { comments: true, votes: true } },
        votes: { select: { type: true, userId: true } },
        bookmarks: { select: { userId: true } },
      },
      orderBy: { createdAt: order },
    });

    const getScore = (votes: { type: string }[] = []) =>
      votes.reduce((acc, v) => acc + (v.type === "UP" ? 1 : -1), 0);

    if (sort === "top") {
      posts.sort((a, b) => {
        const diff = getScore(b.votes) - getScore(a.votes);
        return order === "asc" ? -diff : diff;
      });
    } else if (sort === "hot") {
      posts.sort((a, b) => {
        const scoreA = getScore(a.votes) + (a._count?.comments ?? 0) * 2;
        const scoreB = getScore(b.votes) + (b._count?.comments ?? 0) * 2;
        const diff = scoreB - scoreA;
        return order === "asc" ? -diff : diff;
      });
    }

    if (!userId) {
      const cacheKey = `posts:pub:${subreddit || "all"}:${tag || "all"}:${sort}:${order}:${q}`;
      setCache(cacheKey, posts, 8000);
    }
    return res.json(posts);
  })
);

postRoutes.get(
  "/saved",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const bookmarks = await db.bookmark.findMany({
      where: { userId },
      include: {
        post: {
          include: {
            author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
            subreddit: {
              include: {
                creator: { select: { id: true, username: true } },
                moderators: { select: { id: true } },
                subscribers: { where: { userId }, select: { userId: true } },
              },
            },
            _count: { select: { comments: true, votes: true } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const visiblePosts = bookmarks
      .map((b) => b.post)
      .filter((p) => {
        if (!p) return false;
        const isMod =
          userRole === "ADMIN" ||
          p.subreddit.creatorId === userId ||
          p.subreddit.moderators.some((m) => m.id === userId);
        if (p.status !== "APPROVED" && p.authorId !== userId && !isMod) return false;
        if (p.subreddit.isPrivate && !isMod && p.subreddit.subscribers.length === 0) return false;
        return true;
      });
    return res.json(visiblePosts);
  })
);

postRoutes.get(
  "/highlights",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    if (!userId) {
      const cached = getCached<any>("posts:highlights:pub");
      if (cached) return res.json(cached);
    }

    const subWhere =
      userRole === "ADMIN"
        ? {}
        : userId
          ? {
              OR: [
                { isPrivate: false },
                { creatorId: userId },
                { moderators: { some: { id: userId } } },
                { subscribers: { some: { userId } } },
              ],
            }
          : { isPrivate: false };

    const recent = await db.post.findMany({
      where: { status: "APPROVED", subreddit: subWhere },
      select: {
        id: true,
        title: true,
        content: true,
        mediaUrl: true,
        mediaType: true,
        attachments: true,
        tags: true,
        createdAt: true,
        subreddit: { select: { id: true, name: true } },
        author: { select: { username: true } },
        votes: { select: { type: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });

    const latest = recent.slice(0, 12);
    const hasImg = (p: any) =>
      Boolean(p.mediaUrl) ||
      (Array.isArray(p.attachments) && p.attachments.some((a: any) => a?.type === "IMAGE")) ||
      /!\[[^\]]*\]\(([^)\s]+)\)/.test(p.content || "");
    const score = (p: any) =>
      (p.votes || []).reduce((acc: number, v: any) => acc + (v.type === "UP" ? 1 : -1), 0) +
      (p._count?.comments ?? 0) * 2 +
      (hasImg(p) ? 2 : 0);

    const hot = [...recent].sort((a, b) => score(b) - score(a)).slice(0, 12);
    const payload = { hot, latest };
    if (!userId) setCache("posts:highlights:pub", payload, 15000);
    return res.json(payload);
  })
);

postRoutes.get(
  "/link-preview",
  asyncHandler(async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      return res.status(400).json({ error: "Valid http(s) url is required" });
    }
    const preview = await fetchLinkPreview(rawUrl);
    return res.json(preview);
  })
);

postRoutes.get(
  "/link-preview",
  asyncHandler(async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    if (!rawUrl) return res.status(400).json({ error: "Missing url query parameter" });
    const preview = await fetchLinkPreview(rawUrl);
    return res.json(preview);
  })
);

postRoutes.get(
  "/link-preview",
  asyncHandler(async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      return res.status(400).json({ error: "Valid http/https url query param is required" });
    }
    const preview = await fetchLinkPreview(rawUrl);
    return res.json(preview);
  })
);

postRoutes.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const post = await db.post.findUnique({
      where: { id: req.params.id },
      include: {
        author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
        subreddit: {
          include: {
            creator: { select: { id: true, username: true } },
            moderators: { select: { id: true } },
          },
        },
        votes: { select: { type: true, userId: true } },
        bookmarks: { select: { userId: true } },
        _count: { select: { comments: true, votes: true } },
        comments: {
          where: { parentId: null },
          include: {
            author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
            votes: { select: { type: true, userId: true } },
            replies: {
              include: {
                author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
                votes: { select: { type: true, userId: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!post) return res.status(404).json({ error: "Post not found" });

    if (post.subreddit.isPrivate) {
      const isMod = post.subreddit.moderators.some((m) => m.id === userId);
      const isSub = userId
        ? Boolean(
            await db.subscription.findUnique({
              where: { userId_subredditId: { userId, subredditId: post.subredditId } },
            })
          )
        : false;
      const hasSubAccess =
        Boolean(userId) && (userRole === "ADMIN" || post.subreddit.creatorId === userId || isMod || isSub);
      if (!hasSubAccess) {
        return res.status(403).json({ error: "This post belongs to a private community" });
      }
    }
    if (post.status !== "APPROVED") {
      const isMod = post.subreddit.moderators.some((m) => m.id === userId);
      const canView =
        Boolean(userId) &&
        (userRole === "ADMIN" || post.authorId === userId || post.subreddit.creatorId === userId || isMod);
      if (!canView) {
        return res.status(403).json({ error: "This post is awaiting moderator approval" });
      }
    }
    return res.json(post);
  })
);

postRoutes.post(
  "/",
  validateBody(createPostSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const subreddit = await db.subreddit.findUnique({
      where: { id: body.subredditId },
      include: { moderators: { select: { id: true } } },
    });
    if (!subreddit) return res.status(404).json({ error: "Community not found or was deleted" });

    const isCommunityAdmin =
      userRole === "ADMIN" ||
      subreddit.creatorId === userId ||
      subreddit.moderators.some((m) => m.id === userId);

    const isMember = await db.subscription.findUnique({
      where: { userId_subredditId: { userId, subredditId: body.subredditId } },
    });
    if (!isMember && !isCommunityAdmin) {
      return res.status(403).json({
        error: `You must join d/${subreddit.name} before you can post in this community`,
        requiresJoin: true,
        subredditName: subreddit.name,
        subredditId: subreddit.id,
      });
    }

    try {
      let linkPreview = null;
      if (body.linkUrl) {
        linkPreview = await fetchLinkPreview(body.linkUrl);
      }

      let attachments = body.attachments ?? null;
      if (attachments && Array.isArray(attachments)) {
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

      const memberState = isCommunityAdmin ? null : await getEffectiveMemberState(subreddit.id, userId);
      if (memberState?.isBanned) {
        return res.status(403).json({ error: `You are banned from d/${subreddit.name}` });
      }
      if (memberState && !memberState.canPost) {
        return res.status(403).json({
          error: `Posting is restricted for your account in d/${subreddit.name}${memberState.reason ? `: ${memberState.reason}` : ""}`,
        });
      }

      const initialStatus =
        !isCommunityAdmin && (subreddit.requirePostApproval || memberState?.requireApproval) ? "PENDING" : "APPROVED";

      const post = await db.post.create({
        data: {
          title: body.title,
          content: body.content,
          tags: normalizeTags(body.tags),
          status: initialStatus,
          authorId: userId,
          subredditId: body.subredditId,
          mediaUrl: body.mediaUrl,
          mediaType: body.mediaType,
          linkPreview: linkPreview ? linkPreview : undefined,
          attachments: attachments ? attachments : undefined,
        } as any,
        include: {
          author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
          subreddit: { include: { creator: { select: { id: true, username: true } } } },
          _count: { select: { comments: true, votes: true } },
          votes: { select: { type: true, userId: true } },
          bookmarks: { select: { userId: true } },
        },
      });

      if (initialStatus === "APPROVED") {
        const subscribers = await db.subscription.findMany({
          where: { subredditId: body.subredditId, userId: { not: userId }, user: { notifyPosts: true } },
        });
        if (subscribers.length > 0) {
          await db.notification.createMany({
            data: subscribers.map((sub) => ({
              type: "POST_IN_SUBREDDIT",
              userId: sub.userId,
              actorId: userId,
              postId: post.id,
              subredditId: body.subredditId,
            })),
          });
        }

        invalidateCache("posts:");
        invalidateCache("subs:");
        invalidateCache("tags:");
        enqueuePostVectorSync(post.id);
      } else {
        const modRecipientIds = Array.from(
          new Set(
            [subreddit.creatorId, ...subreddit.moderators.map((m) => m.id)].filter(
              (id): id is string => Boolean(id) && id !== userId
            )
          )
        );
        if (modRecipientIds.length > 0) {
          await db.notification.createMany({
            data: modRecipientIds.map((recipientId) => ({
              type: "POST_PENDING_APPROVAL",
              userId: recipientId,
              actorId: userId,
              postId: post.id,
              subredditId: subreddit.id,
              message: post.title.slice(0, 80),
            })),
          });
        }
      }
      return res.json(post);
    } catch (e) {
      console.error(e);
      return res.status(400).json({ error: "Could not create post" });
    }
  })
);

postRoutes.post(
  "/:id/vote",
  validateBody(votePostSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) return res.status(404).json({ error: "Post not found or was deleted" });

    const isSubMod =
      userRole === "ADMIN" ||
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod) {
      if (post.status !== "APPROVED") {
        return res.status(403).json({ error: "Cannot vote on an unapproved post" });
      }
      if (post.subreddit.isPrivate) {
        const subMem = await db.subscription.findUnique({
          where: { userId_subredditId: { userId, subredditId: post.subredditId } },
        });
        if (!subMem) return res.status(403).json({ error: "This post belongs to a private community" });
      }
      const mState = await getEffectiveMemberState(post.subredditId, userId);
      if (mState.isBanned || !mState.canVote) {
        return res.status(403).json({ error: `Voting is restricted for your account in d/${post.subreddit.name}` });
      }
    }

    try {
      let isNewUpvote = false;
      await db.$transaction(async (tx) => {
        const existing = await tx.vote.findUnique({
          where: { userId_postId: { userId, postId: id } },
        });

        if (existing && existing.type === body.type) {
          await tx.vote.delete({ where: { userId_postId: { userId, postId: id } } });
          return;
        }

        isNewUpvote = body.type === "UP" && (!existing || existing.type !== "UP");
        await tx.vote.upsert({
          where: { userId_postId: { userId, postId: id } },
          update: { type: body.type },
          create: { type: body.type, userId, postId: id },
        });
      });

      if (isNewUpvote && post.authorId !== userId) {
        const authorPrefs = await db.user.findUnique({
          where: { id: post.authorId },
          select: { notifyUpvotes: true },
        });
        if (authorPrefs?.notifyUpvotes !== false) {
          const existingNotif = await db.notification.findFirst({
            where: { userId: post.authorId, actorId: userId, postId: post.id, type: "POST_UPVOTED" },
          });
          if (!existingNotif) {
            await db.notification.create({
              data: {
                type: "POST_UPVOTED",
                userId: post.authorId,
                actorId: userId,
                postId: post.id,
                message: post.title.slice(0, 80),
              },
            });
          }
        }
      }
      invalidateCache("posts:");
      return res.json({ action: "voted" });
    } catch (e) {
      if (isPrismaNotFound(e) || isPrismaFkError(e)) {
        return res.status(404).json({ error: "Post was deleted" });
      }
      console.error(e);
      return res.status(400).json({ error: "Could not vote" });
    }
  })
);

postRoutes.post(
  "/:id/save",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) return res.status(404).json({ error: "Post not found or was deleted" });

    const isSubMod =
      userRole === "ADMIN" ||
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod && post.authorId !== userId) {
      if (post.status !== "APPROVED") {
        return res.status(403).json({ error: "Cannot save an unapproved post" });
      }
      if (post.subreddit.isPrivate) {
        const subMem = await db.subscription.findUnique({
          where: { userId_subredditId: { userId, subredditId: post.subredditId } },
        });
        if (!subMem) return res.status(403).json({ error: "This post belongs to a private community" });
      }
    }

    try {
      const existing = await db.bookmark.findUnique({
        where: { userId_postId: { userId, postId: id } },
      });

      if (existing) {
        await db.bookmark.deleteMany({ where: { userId, postId: id } });
        invalidateCache("posts:");
        return res.json({ saved: false });
      }
      await db.bookmark.create({ data: { userId, postId: id } });
      invalidateCache("posts:");
      return res.json({ saved: true });
    } catch (e) {
      if (isPrismaNotFound(e) || isPrismaFkError(e)) {
        return res.status(404).json({ error: "Post was deleted" });
      }
      console.error(e);
      return res.status(400).json({ error: "Could not toggle save" });
    }
  })
);

postRoutes.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) return res.status(404).json({ error: "Post was already deleted", alreadyDeleted: true });

    const isMod =
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (post.authorId !== userId && userRole !== "ADMIN" && !isMod) {
      return res.status(403).json({ error: "Forbidden" });
    }

    try {
      const del = await db.post.deleteMany({ where: { id } });
      if (del.count === 0) {
        return res.status(404).json({ error: "Post was already deleted", alreadyDeleted: true });
      }

      await db.report.updateMany({
        where: { targetId: id, type: "POST", resolved: false },
        data: { resolved: true },
      });

      if (post.authorId !== userId) {
        const actorRoleLabel = userRole === "ADMIN" ? "an Admin" : "a Community Moderator";
        await db.notification.create({
          data: {
            type: "MOD_ACTION",
            userId: post.authorId,
            actorId: userId,
            subredditId: post.subredditId,
            message: `Your post "${post.title.slice(0, 60)}" in d/${post.subreddit.name} was removed by ${actorRoleLabel}`,
          },
        });
      }

      invalidateCache("posts:");
      invalidateBm25Index();
      invalidateCache("subs:");
      invalidateCache("tags:");
      return res.json({ message: "Deleted" });
    } catch (err) {
      if (isPrismaNotFound(err)) {
        return res.status(404).json({ error: "Post was already deleted", alreadyDeleted: true });
      }
      return res.status(500).json({ error: "Failed to delete" });
    }
  })
);

postRoutes.patch(
  "/:id",
  validateBody(editPostSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    const id = req.params.id;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) return res.status(404).json({ error: "Post was deleted and can no longer be edited" });
    if (post.authorId !== userId) return res.status(403).json({ error: "Forbidden" });
    if (body.expectedUpdatedAt && post.updatedAt.toISOString() !== body.expectedUpdatedAt) {
      return res.status(409).json({
        error: "This post was updated elsewhere while you were editing. Please refresh to see the latest version.",
      });
    }

    const isSubMod =
      req.userRole === "ADMIN" ||
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod) {
      const mState = await getEffectiveMemberState(post.subredditId, userId);
      if (mState.isBanned) {
        return res.status(403).json({ error: `You are banned from d/${post.subreddit.name}` });
      }
    }

    try {
      if (body.subredditId && body.subredditId !== post.subredditId) {
        const newSub = await db.subreddit.findUnique({ where: { id: body.subredditId } });
        if (!newSub) return res.status(404).json({ error: "Target community no longer exists" });
      }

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

      const updatedPost = await db.post.update({
        where: { id },
        data: {
          title: body.title !== undefined ? body.title : undefined,
          content: body.content !== undefined ? body.content : undefined,
          tags: body.tags !== undefined ? normalizeTags(body.tags) : undefined,
          subredditId: body.subredditId !== undefined ? body.subredditId : undefined,
          attachments: body.attachments !== undefined ? attachments : undefined,
          mediaUrl: body.attachments !== undefined ? null : undefined,
          mediaType: body.attachments !== undefined ? null : undefined,
        },
        include: {
          author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
          subreddit: { include: { creator: { select: { id: true, username: true } } } },
          _count: { select: { comments: true, votes: true } },
          votes: { select: { type: true, userId: true } },
          bookmarks: { select: { userId: true } },
        },
      });
      invalidateCache("posts:");
      invalidateCache("subs:");
      invalidateCache("tags:");
      enqueuePostVectorSync(updatedPost.id);
      return res.json(updatedPost);
    } catch (err) {
      if (isPrismaNotFound(err)) {
        return res.status(404).json({ error: "Post was deleted while you were editing" });
      }
      if (isPrismaFkError(err)) {
        return res.status(404).json({ error: "Target community no longer exists" });
      }
      return res.status(500).json({ error: "Failed to edit" });
    }
  })
);

postRoutes.patch(
  "/:id/note",
  validateBody(noteSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const id = req.params.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (userRole !== "ADMIN") return res.status(403).json({ error: "Forbidden" });

    try {
      const post = await db.post.update({
        where: { id },
        data: { communityNote: req.body.communityNote },
      });
      if (post.authorId !== userId) {
        await db.notification.create({
          data: {
            type: "MOD_ACTION",
            userId: post.authorId,
            actorId: userId,
            postId: post.id,
            message: `Admin added a Community Note on "${post.title.slice(0, 60)}"`,
          },
        });
      }
      invalidateCache("posts:");
      return res.json(post);
    } catch (err) {
      if (isPrismaNotFound(err)) {
        return res.status(404).json({ error: "Post was deleted and no longer exists" });
      }
      return res.status(500).json({ error: "Failed to add note" });
    }
  })
);
