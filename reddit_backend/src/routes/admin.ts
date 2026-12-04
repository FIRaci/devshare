import { Elysia, t } from "elysia";
import { db, invalidateCache } from "../db";
import { ensureBotSchedulerConfig } from "../bots/bot-personas";
import { triggerBotCycle } from "../bots/bot-scheduler";

function requireAdmin(userId: string | null, userRole: string | null, set: any) {
  if (!userId) {
    set.status = 401;
    return { error: "Unauthorized" };
  }
  if (userRole !== "ADMIN") {
    set.status = 403;
    return { error: "Forbidden: Admin access required" };
  }
  return null;
}

export const adminRoutes = new Elysia({ prefix: "/admin" })
  .get("/stats", async ({ userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;

    const [users, posts, comments, subreddits, pendingReports, resolvedReports] = await Promise.all([
      db.user.count(),
      db.post.count(),
      db.comment.count(),
      db.subreddit.count(),
      db.report.count({ where: { resolved: false } }),
      db.report.count({ where: { resolved: true } }),
    ]);

    return { users, posts, comments, subreddits, pendingReports, resolvedReports };
  })

  .get("/users", async ({ query, userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;

    const q = (query?.q as string | undefined)?.trim();
    return db.user.findMany({
      where: q
        ? {
            OR: [
              { username: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        isBot: true,
        karma: true,
        avatarColor: true,
        avatarUrl: true,
        createdAt: true,
        _count: { select: { posts: true, comments: true, reports: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  })

  .patch(
    "/users/:id/role",
    async ({ params: { id }, body, userId, userRole, set }: any) => {
      const deny = requireAdmin(userId, userRole, set);
      if (deny) return deny;

      if (id === userId && body.role !== "ADMIN") {
        set.status = 400;
        return { error: "Cannot demote your own admin account" };
      }

      try {
        return await db.user.update({
          where: { id },
          data: { role: body.role },
          select: { id: true, username: true, email: true, role: true },
        });
      } catch {
        set.status = 404;
        return { error: "User not found" };
      }
    },
    { body: t.Object({ role: t.Union([t.Literal("USER"), t.Literal("ADMIN")]) }) }
  )

  .delete("/users/:id", async ({ params: { id }, userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;

    if (id === userId) {
      set.status = 400;
      return { error: "Cannot delete your own admin account" };
    }

    try {
      await db.$transaction(async (tx) => {
        await tx.report.deleteMany({ where: { reporterId: id } });
        await tx.subreddit.updateMany({ where: { creatorId: id }, data: { creatorId: null } });
        await tx.user.delete({ where: { id } });
      });
      invalidateCache("posts:");
      invalidateCache("subs:");
      return { message: "User deleted" };
    } catch {
      set.status = 404;
      return { error: "User not found" };
    }
  })

  .get("/reports", async ({ query, userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;

    const status = (query?.status as string | undefined) || "all";
    const where = status === "pending" ? { resolved: false } : status === "resolved" ? { resolved: true } : undefined;

    const reports = await db.report.findMany({
      where,
      include: { reporter: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } } },
      orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
      take: 100,
    });

    const postIds = reports.filter((r) => r.type === "POST").map((r) => r.targetId);
    const commentIds = reports.filter((r) => r.type === "COMMENT").map((r) => r.targetId);
    const subIds = reports.filter((r) => r.type === "SUBREDDIT").map((r) => r.targetId);

    const [posts, comments, subs] = await Promise.all([
      postIds.length
        ? db.post.findMany({
            where: { id: { in: postIds } },
            select: {
              id: true,
              title: true,
              content: true,
              tags: true,
              author: { select: { username: true } },
              subreddit: { select: { name: true } },
            },
          })
        : [],
      commentIds.length
        ? db.comment.findMany({
            where: { id: { in: commentIds } },
            select: {
              id: true,
              content: true,
              postId: true,
              author: { select: { username: true } },
            },
          })
        : [],
      subIds.length
        ? db.subreddit.findMany({
            where: { id: { in: subIds } },
            select: {
              id: true,
              name: true,
              description: true,
              category: true,
              tags: true,
              creator: { select: { username: true } },
              _count: { select: { posts: true, subscribers: true } },
            },
          })
        : [],
    ]);

    const postMap = new Map(posts.map((p) => [p.id, p]));
    const commentMap = new Map(comments.map((c) => [c.id, c]));
    const subMap = new Map(subs.map((s) => [s.id, s]));

    return reports.map((r) => {
      const target =
        r.type === "POST"
          ? postMap.get(r.targetId) || null
          : r.type === "COMMENT"
          ? commentMap.get(r.targetId) || null
          : r.type === "SUBREDDIT"
          ? subMap.get(r.targetId) || null
          : null;
      return { ...r, target, targetDeleted: !target };
    });
  })

  .patch(
    "/reports/:id",
    async ({ params: { id }, body, userId, userRole, set }: any) => {
      const deny = requireAdmin(userId, userRole, set);
      if (deny) return deny;

      const report = await db.report.findUnique({ where: { id } });
      if (!report) {
        set.status = 404;
        return { error: "Report not found" };
      }

      if (body.action === "CLEAR_TAGS") {
        try {
          if (report.type === "SUBREDDIT") {
            const sub = await db.subreddit.update({
              where: { id: report.targetId },
              data: { tags: [] },
            });
            if (sub.creatorId && sub.creatorId !== userId) {
              await db.notification.create({
                data: {
                  type: "MOD_ACTION",
                  userId: sub.creatorId,
                  actorId: userId,
                  subredditId: sub.id,
                  message: `Admin cleared tags on community d/${sub.name} due to a tag report`,
                },
              });
            }
          } else if (report.type === "POST") {
            const p = await db.post.update({
              where: { id: report.targetId },
              data: { tags: [] },
            });
            if (p.authorId !== userId) {
              await db.notification.create({
                data: {
                  type: "MOD_ACTION",
                  userId: p.authorId,
                  actorId: userId,
                  postId: p.id,
                  message: `Admin cleared tags on "${p.title.slice(0, 60)}" due to a tag report`,
                },
              });
            }
          }
          invalidateCache("posts:");
          invalidateCache("subs:");
          invalidateCache("tags:");
        } catch {
          // Ignore if target deleted
        }
        await db.report.update({ where: { id }, data: { resolved: true } });
        return { message: "Tags cleared and report resolved" };
      }

      if (body.action === "DELETE_TARGET") {
        try {
          if (report.type === "POST") {
            await db.post.delete({ where: { id: report.targetId } });
          } else if (report.type === "COMMENT") {
            await db.comment.delete({ where: { id: report.targetId } });
          } else if (report.type === "SUBREDDIT") {
            await db.post.deleteMany({ where: { subredditId: report.targetId } });
            await db.subreddit.delete({ where: { id: report.targetId } });
          }
          invalidateCache("posts:");
          invalidateCache("subs:");
          invalidateCache("tags:");
        } catch {
          // Target may already be deleted; still mark report resolved
        }
        await db.report.updateMany({ where: { targetId: report.targetId }, data: { resolved: true } });
        return { message: "Target removed and reports resolved" };
      }

      const nextResolved = body.action !== "REOPEN";
      const updated = await db.report.update({ where: { id }, data: { resolved: nextResolved } });
      return updated;
    },
    {
      body: t.Object({
        action: t.Union([
          t.Literal("RESOLVE"),
          t.Literal("DISMISS"),
          t.Literal("DELETE_TARGET"),
          t.Literal("CLEAR_TAGS"),
          t.Literal("REOPEN"),
        ]),
      }),
    }
  )

  .delete("/reports/:id", async ({ params: { id }, userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;
    try {
      await db.report.delete({ where: { id } });
      return { message: "Report deleted" };
    } catch {
      set.status = 404;
      return { error: "Report not found" };
    }
  })

  .get("/subreddits", async ({ userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;
    return db.subreddit.findMany({
      include: {
        creator: { select: { id: true, username: true } },
        _count: { select: { posts: true, subscribers: true, moderators: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  })

  .get("/bots", async ({ userId, userRole, set }: any) => {
    const deny = requireAdmin(userId, userRole, set);
    if (deny) return deny;

    const [config, bots] = await Promise.all([
      ensureBotSchedulerConfig(),
      db.user.findMany({
        where: { isBot: true },
        select: {
          id: true,
          username: true,
          avatarColor: true,
          karma: true,
          createdAt: true,
          _count: { select: { posts: true, comments: true, votes: true } },
        },
        orderBy: { username: "asc" },
      }),
    ]);

    return { config, bots };
  })

  .patch(
    "/bots/config",
    async ({ body, userId, userRole, set }: any) => {
      const deny = requireAdmin(userId, userRole, set);
      if (deny) return deny;

      await ensureBotSchedulerConfig();
      return db.botSchedulerConfig.update({
        where: { id: "default" },
        data: {
          ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
          ...(body.postIntervalHours !== undefined
            ? { postIntervalHours: body.postIntervalHours }
            : {}),
          ...(body.engageIntervalMinutes !== undefined
            ? { engageIntervalMinutes: body.engageIntervalMinutes }
            : {}),
          ...(body.maxBotPosts !== undefined ? { maxBotPosts: body.maxBotPosts } : {}),
        },
      });
    },
    {
      body: t.Object({
        enabled: t.Optional(t.Boolean()),
        postIntervalHours: t.Optional(t.Number({ minimum: 1, maximum: 168 })),
        engageIntervalMinutes: t.Optional(t.Number({ minimum: 5, maximum: 1440 })),
        maxBotPosts: t.Optional(t.Number({ minimum: 20, maximum: 2000 })),
      }),
    }
  )

  .post(
    "/bots/run",
    async ({ body, userId, userRole, set }: any) => {
      const deny = requireAdmin(userId, userRole, set);
      if (deny) return deny;

      const mode = body?.mode || "all";
      const result = await triggerBotCycle(mode, true);
      const config = await ensureBotSchedulerConfig();
      return { result, config };
    },
    {
      body: t.Object({
        mode: t.Union([t.Literal("auto"), t.Literal("post"), t.Literal("engage"), t.Literal("all")]),
      }),
    }
  );
