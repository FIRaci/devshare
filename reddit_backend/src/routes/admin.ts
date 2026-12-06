import { Router, type Response } from "express";
import { z } from "zod";
import { db, invalidateCache } from "../db";
import { ensureBotSchedulerConfig } from "../bots/bot-personas";
import { triggerBotCycle } from "../bots/bot-scheduler";
import { asyncHandler, validateBody } from "../utils/validate";

function requireAdmin(userId: string | undefined, userRole: string | undefined, res: Response): boolean {
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  if (userRole !== "ADMIN") {
    res.status(403).json({ error: "Forbidden: Admin access required" });
    return false;
  }
  return true;
}

const userRoleSchema = z.object({ role: z.enum(["USER", "ADMIN"]) });

const reportActionSchema = z.object({
  action: z.enum(["RESOLVE", "DISMISS", "DELETE_TARGET", "CLEAR_TAGS", "REOPEN"]),
});

const botConfigSchema = z.object({
  enabled: z.boolean().optional(),
  postIntervalHours: z.number().min(1).max(168).optional(),
  engageIntervalMinutes: z.number().min(5).max(1440).optional(),
  maxBotPosts: z.number().min(20).max(2000).optional(),
});

const botRunSchema = z.object({
  mode: z.enum(["auto", "post", "engage", "all"]),
});

export const adminRoutes = Router();

adminRoutes.get(
  "/stats",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

    const [users, posts, comments, subreddits, pendingReports, resolvedReports] = await Promise.all([
      db.user.count(),
      db.post.count(),
      db.comment.count(),
      db.subreddit.count(),
      db.report.count({ where: { resolved: false } }),
      db.report.count({ where: { resolved: true } }),
    ]);

    return res.json({ users, posts, comments, subreddits, pendingReports, resolvedReports });
  })
);

adminRoutes.get(
  "/users",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

    const q = typeof req.query?.q === "string" ? req.query.q.trim() : undefined;
    const users = await db.user.findMany({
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
    return res.json(users);
  })
);

adminRoutes.patch(
  "/users/:id/role",
  validateBody(userRoleSchema),
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;
    const id = req.params.id;
    if (id === req.userId && req.body.role !== "ADMIN") {
      return res.status(400).json({ error: "Cannot demote your own admin account" });
    }

    try {
      const updated = await db.user.update({
        where: { id },
        data: { role: req.body.role },
        select: { id: true, username: true, email: true, role: true },
      });
      return res.json(updated);
    } catch {
      return res.status(404).json({ error: "User not found" });
    }
  })
);

adminRoutes.delete(
  "/users/:id",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;
    const id = req.params.id;
    if (id === req.userId) {
      return res.status(400).json({ error: "Cannot delete your own admin account" });
    }

    try {
      await db.$transaction(async (tx) => {
        await tx.report.deleteMany({ where: { reporterId: id } });
        await tx.subreddit.updateMany({ where: { creatorId: id }, data: { creatorId: null } });
        await tx.user.delete({ where: { id } });
      });
      invalidateCache("posts:");
      invalidateCache("subs:");
      return res.json({ message: "User deleted" });
    } catch {
      return res.status(404).json({ error: "User not found" });
    }
  })
);

adminRoutes.get(
  "/reports",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

    const status = typeof req.query?.status === "string" ? req.query.status : "all";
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

    const postMap = new Map(posts.map((p): [string, any] => [p.id, p]));
    const commentMap = new Map(comments.map((c): [string, any] => [c.id, c]));
    const subMap = new Map(subs.map((s): [string, any] => [s.id, s]));

    return res.json(
      reports.map((r) => {
        const target =
          r.type === "POST"
            ? postMap.get(r.targetId) || null
            : r.type === "COMMENT"
            ? commentMap.get(r.targetId) || null
            : r.type === "SUBREDDIT"
            ? subMap.get(r.targetId) || null
            : null;
        return { ...r, target, targetDeleted: !target };
      })
    );
  })
);

adminRoutes.patch(
  "/reports/:id",
  validateBody(reportActionSchema),
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;
    const id = req.params.id;
    const userId = req.userId!;

    const report = await db.report.findUnique({ where: { id } });
    if (!report) return res.status(404).json({ error: "Report not found" });

    if (req.body.action === "CLEAR_TAGS") {
      try {
        if (report.type === "SUBREDDIT") {
          const sub = await db.subreddit.update({ where: { id: report.targetId }, data: { tags: [] } });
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
          const p = await db.post.update({ where: { id: report.targetId }, data: { tags: [] } });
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
      return res.json({ message: "Tags cleared and report resolved" });
    }

    if (req.body.action === "DELETE_TARGET") {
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
        // Target may already be deleted
      }
      await db.report.updateMany({ where: { targetId: report.targetId }, data: { resolved: true } });
      return res.json({ message: "Target removed and reports resolved" });
    }

    const nextResolved = req.body.action !== "REOPEN";
    const updated = await db.report.update({ where: { id }, data: { resolved: nextResolved } });
    return res.json(updated);
  })
);

adminRoutes.delete(
  "/reports/:id",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;
    try {
      await db.report.delete({ where: { id: req.params.id } });
      return res.json({ message: "Report deleted" });
    } catch {
      return res.status(404).json({ error: "Report not found" });
    }
  })
);

adminRoutes.get(
  "/subreddits",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;
    const list = await db.subreddit.findMany({
      include: {
        creator: { select: { id: true, username: true } },
        _count: { select: { posts: true, subscribers: true, moderators: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(list);
  })
);

adminRoutes.get(
  "/bots",
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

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

    return res.json({ config, bots });
  })
);

adminRoutes.patch(
  "/bots/config",
  validateBody(botConfigSchema),
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

    await ensureBotSchedulerConfig();
    const updated = await db.botSchedulerConfig.update({
      where: { id: "default" },
      data: {
        ...(req.body.enabled !== undefined ? { enabled: req.body.enabled } : {}),
        ...(req.body.postIntervalHours !== undefined ? { postIntervalHours: req.body.postIntervalHours } : {}),
        ...(req.body.engageIntervalMinutes !== undefined
          ? { engageIntervalMinutes: req.body.engageIntervalMinutes }
          : {}),
        ...(req.body.maxBotPosts !== undefined ? { maxBotPosts: req.body.maxBotPosts } : {}),
      },
    });
    return res.json(updated);
  })
);

adminRoutes.post(
  "/bots/run",
  validateBody(botRunSchema),
  asyncHandler(async (req, res) => {
    if (!requireAdmin(req.userId, req.userRole, res)) return;

    const mode = req.body?.mode || "all";
    const result = await triggerBotCycle(mode, true);
    const config = await ensureBotSchedulerConfig();
    return res.json({ result, config });
  })
);
