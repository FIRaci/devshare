import { Elysia, t } from "elysia";
import { db, getCached, setCache, invalidateCache } from "../db";
import { normalizeTags, sanitizeCategory } from "../utils/tag-helper";
import { invalidateBm25Index } from "../utils/bm25-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { getEffectiveMemberState, isSubAdmin } from "../utils/community-moderation";
import { communityMemberRoutes } from "./community-members";
import {
  communityRecruitmentRoutes,
  sanitizeJoinQuestions,
  sanitizeRules,
} from "./community-recruitment";

export const subredditRoutes = new Elysia({ prefix: "/subreddits" })
  .use(communityMemberRoutes)
  .use(communityRecruitmentRoutes)
  .get("/", async ({ userId, userRole }: any) => {
    if (!userId) {
      const cached = getCached<any>("subs:public");
      if (cached) return cached;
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
      return pubData;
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

    return db.subreddit.findMany({
      where,
      include: {
        _count: { select: { posts: { where: { status: "APPROVED" } }, subscribers: true } },
        creator: { select: { id: true, username: true } },
        moderators: { select: { id: true } },
      },
      orderBy: { posts: { _count: "desc" } },
    });
  })

  .get("/favorites", async ({ userId }) => {
    if (!userId) return [];
    const rows = await db.communityFavorite.findMany({
      where: { userId },
      select: { subredditId: true, subreddit: { select: { name: true } } },
    });
    return rows.map((r) => ({ subredditId: r.subredditId, name: r.subreddit.name }));
  })

  .get("/:name", async ({ params: { name }, userId, userRole, set }: any) => {
    const subreddit = await db.subreddit.findUnique({
      where: { name },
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
            _count: { select: { comments: true, votes: true } }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });
    if (!subreddit) {
      set.status = 404;
      return { error: "Subreddit not found" };
    }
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
        return { ...subreddit, posts: [], accessDenied: true };
      }
    }
    return subreddit;
  })

  .get("/:name/moderators", async ({ params: { name }, set }) => {
    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } } }
    });
    if (!sub) { set.status = 404; return { error: "Subreddit not found" }; }
    return sub.moderators;
  })

  .patch("/:name", async ({ params: { name }, body, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      set.status = 403; return { error: "Only the creator or an admin can update community settings" };
    }

    try {
      const updated = await db.subreddit.update({
        where: { id: sub.id },
        data: {
          description: body.description !== undefined ? body.description : undefined,
          category: body.category !== undefined ? sanitizeCategory(body.category) : undefined,
          tags: body.tags !== undefined ? normalizeTags(body.tags) : undefined,
          requirePostApproval:
            body.requirePostApproval !== undefined ? body.requirePostApproval : undefined,
          isPrivate: body.isPrivate !== undefined ? body.isPrivate : undefined,
          joinPolicy: body.joinPolicy !== undefined ? body.joinPolicy : undefined,
          rules: body.rules !== undefined ? sanitizeRules(body.rules) : undefined,
          joinQuestions:
            body.joinQuestions !== undefined ? sanitizeJoinQuestions(body.joinQuestions) : undefined,
        },
      });
      invalidateCache("subs:");
      invalidateCache("tags:");
      invalidateCache("posts:");
      invalidateBm25Index();
      return updated;
    } catch { set.status = 500; return { error: "Failed to update community" }; }
  }, {
    body: t.Object({
      description: t.Optional(t.String({ maxLength: 500 })),
      category: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
      requirePostApproval: t.Optional(t.Boolean()),
      isPrivate: t.Optional(t.Boolean()),
      joinPolicy: t.Optional(t.Union([t.Literal("OPEN"), t.Literal("APPROVAL_REQUIRED")])),
      rules: t.Optional(t.Array(t.Any())),
      joinQuestions: t.Optional(t.Array(t.String())),
    })
  })

  .post("/", async ({ body, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }

    try {
      const subreddit = await db.subreddit.create({
        data: {
          name: body.name,
          description: body.description,
          category: sanitizeCategory(body.category),
          tags: normalizeTags(body.tags),
          requirePostApproval: Boolean(body.requirePostApproval),
          isPrivate: Boolean(body.isPrivate),
          joinPolicy: body.joinPolicy === "APPROVAL_REQUIRED" ? "APPROVAL_REQUIRED" : "OPEN",
          rules: body.rules !== undefined ? sanitizeRules(body.rules) : [],
          joinQuestions:
            body.joinQuestions !== undefined ? sanitizeJoinQuestions(body.joinQuestions) : [],
          creatorId: userId,
          moderators: { connect: { id: userId } }
        }
      });

      await db.subscription.create({
        data: { userId, subredditId: subreddit.id }
      });

      invalidateCache("subs:");
      invalidateCache("tags:");
      return subreddit;
    } catch {
      set.status = 400;
      return { error: "Subreddit already exists or invalid" };
    }
  }, {
    body: t.Object({
      name: t.String({ minLength: 3, maxLength: 21 }),
      description: t.Optional(t.String()),
      category: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
      requirePostApproval: t.Optional(t.Boolean()),
      isPrivate: t.Optional(t.Boolean()),
      joinPolicy: t.Optional(t.Union([t.Literal("OPEN"), t.Literal("APPROVAL_REQUIRED")])),
      rules: t.Optional(t.Array(t.Any())),
      joinQuestions: t.Optional(t.Array(t.String())),
    })
  })

  .get("/:name/pending-posts", async ({ params: { name }, userId, userRole, set }: any) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) { set.status = 404; return { error: "Subreddit not found" }; }
    if (!isSubAdmin(sub, userId, userRole)) {
      set.status = 403;
      return { error: "Forbidden: Community moderator or admin required" };
    }

    return db.post.findMany({
      where: { subredditId: sub.id, status: "PENDING" },
      include: {
        author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
        subreddit: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  })

  .post(
    "/:name/posts/:postId/moderate",
    async ({ params: { name, postId }, body, userId, userRole, set }: any) => {
      if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
      const sub = await db.subreddit.findUnique({
        where: { name },
        include: { moderators: { select: { id: true } } },
      });
      if (!sub) { set.status = 404; return { error: "Subreddit not found" }; }
      if (!isSubAdmin(sub, userId, userRole)) {
        set.status = 403;
        return { error: "Forbidden: Community moderator or admin required" };
      }

      const post = await db.post.findFirst({
        where: { id: postId, subredditId: sub.id },
      });
      if (!post) { set.status = 404; return { error: "Post not found" }; }
      if (post.status !== "PENDING") {
        set.status = 400;
        return { error: `Post has already been ${post.status.toLowerCase()}` };
      }

      const nextStatus = body.action === "APPROVE" ? "APPROVED" : "REJECTED";
      const updated = await db.post.update({
        where: { id: post.id },
        data: { status: nextStatus },
      });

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

      return updated;
    },
    {
      body: t.Object({
        action: t.Union([t.Literal("APPROVE"), t.Literal("REJECT")]),
      }),
    }
  )

  .post("/:name/moderators", async ({ params: { name }, body, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name }, include: { creator: true } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      set.status = 403; return { error: "Only the creator or an admin can add moderators" };
    }
    const target = await db.user.findUnique({ where: { id: body.userId } });
    if (!target) { set.status = 404; return { error: "User not found" }; }

    try {
      await db.subreddit.update({
        where: { id: sub.id },
        data: { moderators: { connect: { id: target.id } } }
      });
      invalidateCache("subs:");
      return { message: `u/${target.username} added as moderator` };
    } catch { set.status = 500; return { error: "Failed to add moderator" }; }
  }, {
    body: t.Object({ userId: t.String() })
  })

  .delete("/:name/moderators/:userId", async ({ params: { name, userId: targetId }, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      set.status = 403; return { error: "Only the creator or an admin can remove moderators" };
    }
    if (targetId === sub.creatorId) {
      set.status = 400; return { error: "Cannot remove the creator as moderator" };
    }

    try {
      await db.subreddit.update({
        where: { id: sub.id },
        data: { moderators: { disconnect: { id: targetId } } }
      });
      invalidateCache("subs:");
      return { message: "Moderator removed" };
    } catch { set.status = 500; return { error: "Failed to remove moderator" }; }
  })

  .delete("/:name", async ({ params: { name }, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }

    if (userRole !== "ADMIN" && sub.creatorId !== userId) {
      set.status = 403; return { error: "Forbidden" };
    }

    try {
      await db.post.deleteMany({ where: { subredditId: sub.id } });
      await db.subreddit.delete({ where: { name } });
      invalidateCache("subs:");
      invalidateCache("posts:");
      return { success: true };
    } catch (e) {
      console.error(e);
      set.status = 500; return { error: "Failed to delete" };
    }
  })

  .post("/:name/join", async ({ params: { name }, body, userId, userRole, set }: any) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) { set.status = 404; return { error: "Not found" }; }

    try {
      const existing = await db.subscription.findUnique({
        where: { userId_subredditId: { userId, subredditId: sub.id } }
      });

      if (existing) {
        await db.subscription.delete({
          where: { userId_subredditId: { userId, subredditId: sub.id } }
        });
        invalidateCache("subs:");
        return { action: "left" };
      }

      const memberState = await getEffectiveMemberState(sub.id, userId);
      if (memberState.isBanned) {
        set.status = 403;
        return {
          error: `You are banned from d/${sub.name}${memberState.reason ? `: ${memberState.reason}` : ""}`,
        };
      }

      if (body?.cancelRequest) {
        await db.communityJoinRequest.deleteMany({
          where: { subredditId: sub.id, userId, status: "PENDING" },
        });
        return { action: "cancelled" };
      }

      const canBypass = isSubAdmin(sub, userId, userRole);
      const subRules = Array.isArray(sub.rules) ? sub.rules : [];
      const questions = Array.isArray(sub.joinQuestions) ? sub.joinQuestions : [];

      if (!canBypass) {
        if (subRules.length > 0 && !body?.rulesAccepted) {
          set.status = 400;
          return { error: "You must read and accept the community rules before joining" };
        }

        if (questions.length > 0) {
          const providedAnswers = Array.isArray(body?.answers) ? body.answers : [];
          for (let i = 0; i < questions.length; i++) {
            const ans = String(providedAnswers[i]?.answer || "").trim();
            if (!ans) {
              set.status = 400;
              return { error: `Please answer question ${i + 1}: ${questions[i]}` };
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

          return { action: "requested", status: "PENDING" };
        }
      }

      await db.subscription.create({
        data: { userId, subredditId: sub.id }
      });
      invalidateCache("subs:");
      return { action: "joined" };
    } catch (e) {
      console.error(e);
      set.status = 500;
      return { error: "Could not change subscription status" };
    }
  }, {
    body: t.Optional(
      t.Object({
        rulesAccepted: t.Optional(t.Boolean()),
        cancelRequest: t.Optional(t.Boolean()),
        answers: t.Optional(
          t.Array(
            t.Object({
              question: t.String(),
              answer: t.String(),
            })
          )
        ),
      })
    ),
  })

  .post("/:name/favorite", async ({ params: { name }, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }

    try {
      const existing = await db.communityFavorite.findUnique({
        where: { userId_subredditId: { userId, subredditId: sub.id } },
      });

      if (existing) {
        await db.communityFavorite.delete({
          where: { userId_subredditId: { userId, subredditId: sub.id } },
        });
        return { action: "unfavorited", subredditId: sub.id, name: sub.name };
      }

      await db.communityFavorite.create({
        data: { userId, subredditId: sub.id },
      });
      return { action: "favorited", subredditId: sub.id, name: sub.name };
    } catch (e) {
      console.error(e);
      set.status = 500;
      return { error: "Could not change favorite status" };
    }
  });
