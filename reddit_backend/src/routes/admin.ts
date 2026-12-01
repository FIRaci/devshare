import { Elysia, t } from "elysia";
import { db, invalidateCache } from "../db";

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

    const [posts, comments] = await Promise.all([
      postIds.length
        ? db.post.findMany({
            where: { id: { in: postIds } },
            select: {
              id: true,
              title: true,
              content: true,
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
    ]);

    const postMap = new Map(posts.map((p) => [p.id, p]));
    const commentMap = new Map(comments.map((c) => [c.id, c]));

    return reports.map((r) => {
      const target = r.type === "POST" ? postMap.get(r.targetId) || null : commentMap.get(r.targetId) || null;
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

      if (body.action === "DELETE_TARGET") {
        try {
          if (report.type === "POST") {
            await db.post.delete({ where: { id: report.targetId } });
          } else if (report.type === "COMMENT") {
            await db.comment.delete({ where: { id: report.targetId } });
          }
          invalidateCache("posts:");
          invalidateCache("subs:");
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
        action: t.Union([t.Literal("RESOLVE"), t.Literal("DISMISS"), t.Literal("DELETE_TARGET"), t.Literal("REOPEN")]),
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
  });
