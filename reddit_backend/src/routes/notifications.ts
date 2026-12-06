import { Router } from "express";
import { db } from "../db";
import { asyncHandler } from "../utils/validate";

export const notificationRoutes = Router();

notificationRoutes.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const notifications = await db.notification.findMany({
      where: { userId },
      include: {
        actor: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    const subIds = Array.from(new Set(notifications.map((n) => n.subredditId).filter(Boolean) as string[]));
    const subs = subIds.length
      ? await db.subreddit.findMany({ where: { id: { in: subIds } }, select: { id: true, name: true } })
      : [];
    const subNameMap = new Map(subs.map((s) => [s.id, s.name]));

    return res.json(
      notifications.map((n) => ({
        ...n,
        subredditName: n.subredditId ? subNameMap.get(n.subredditId) || null : null,
      }))
    );
  })
);

notificationRoutes.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    await db.notification.updateMany({
      where: { id: req.params.id, userId },
      data: { isRead: true },
    });

    return res.json({ success: true });
  })
);

notificationRoutes.post(
  "/readAll",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    await db.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return res.json({ success: true });
  })
);
