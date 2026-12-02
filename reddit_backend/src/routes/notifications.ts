import { Elysia } from "elysia";
import { db } from "../db";

export const notificationRoutes = new Elysia({ prefix: "/notifications" })
  .get("/", async ({ userId, set }) => {
    if (!userId) {
      set.status = 401;
      return { error: "Unauthorized" };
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

    return notifications.map((n) => ({
      ...n,
      subredditName: n.subredditId ? subNameMap.get(n.subredditId) || null : null,
    }));
  })

  .post("/:id/read", async ({ params: { id }, userId, set }) => {
    if (!userId) {
      set.status = 401;
      return { error: "Unauthorized" };
    }

    await db.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });

    return { success: true };
  })

  .post("/readAll", async ({ userId, set }) => {
    if (!userId) {
      set.status = 401;
      return { error: "Unauthorized" };
    }

    await db.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return { success: true };
  });
