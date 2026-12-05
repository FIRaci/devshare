import { Elysia, t } from "elysia";
import { db, getCached, setCache, invalidateCache } from "../db";
import { normalizeTags, sanitizeCategory } from "../utils/tag-helper";
import { invalidateBm25Index } from "../utils/bm25-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";

function isSubAdmin(
  sub: { creatorId: string | null; moderators: Array<{ id: string }> },
  userId: string | null,
  userRole: string | null
): boolean {
  if (!userId) return false;
  if (userRole === "ADMIN" || sub.creatorId === userId) return true;
  return sub.moderators.some((m) => m.id === userId);
}

export const subredditRoutes = new Elysia({ prefix: "/subreddits" })
  .get("/", async () => {
    const cached = getCached<any>('subs:all');
    if (cached) return cached;
    const data = await db.subreddit.findMany({
      include: {
        _count: { select: { posts: { where: { status: "APPROVED" } }, subscribers: true } },
        creator: { select: { id: true, username: true } },
        moderators: { select: { id: true } },
      },
      orderBy: { posts: { _count: "desc" } }
    });
    setCache('subs:all', data, 30000);
    return data;
  })

  .get("/favorites", async ({ userId }) => {
    if (!userId) return [];
    const rows = await db.communityFavorite.findMany({
      where: { userId },
      select: { subredditId: true, subreddit: { select: { name: true } } },
    });
    return rows.map((r) => ({ subredditId: r.subredditId, name: r.subreddit.name }));
  })

  .get("/:name", async ({ params: { name }, set }) => {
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

  // GET members - list subscribers with roles
  .get("/:name/members", async ({ params: { name }, set }) => {
    const sub = await db.subreddit.findUnique({
      where: { name },
      include: {
        creator: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
        moderators: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
        subscribers: {
          include: { user: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } } },
          orderBy: { createdAt: "desc" },
          take: 50
        }
      }
    });
    if (!sub) { set.status = 404; return { error: "Subreddit not found" }; }

    const modIds = new Set(sub.moderators.map(m => m.id));
    const members = sub.subscribers.map(s => ({
      ...s.user,
      role: s.user.id === sub.creator?.id ? 'OWNER' : modIds.has(s.user.id) ? 'MODERATOR' : 'MEMBER',
      joinedAt: s.createdAt
    }));
    // Ensure creator is always first
    members.sort((a, b) => a.role === 'OWNER' ? -1 : b.role === 'OWNER' ? 1 : 0);
    return members;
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
        },
      });
      invalidateCache("subs:");
      invalidateCache("tags:");
      return updated;
    } catch { set.status = 500; return { error: "Failed to update community" }; }
  }, {
    body: t.Object({
      description: t.Optional(t.String({ maxLength: 500 })),
      category: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
      requirePostApproval: t.Optional(t.Boolean()),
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
          where: { subredditId: sub.id, userId: { notIn: [userId, post.authorId] } },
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

  .post("/:name/join", async ({ params: { name }, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const sub = await db.subreddit.findUnique({ where: { name } });
    if (!sub) { set.status = 404; return { error: "Not found" }; }

    try {
      const existing = await db.subscription.findUnique({
        where: { userId_subredditId: { userId, subredditId: sub.id } }
      });

      if (existing) {
        await db.subscription.delete({
          where: { userId_subredditId: { userId, subredditId: sub.id } }
        });
        return { action: "left" };
      } else {
        await db.subscription.create({
          data: { userId, subredditId: sub.id }
        });
        return { action: "joined" };
      }
    } catch (e) {
      console.error(e);
      set.status = 500;
      return { error: "Could not change subscription status" };
    }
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
