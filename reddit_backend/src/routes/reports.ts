import { Elysia, t } from "elysia";
import { db } from "../db";

export const reportRoutes = new Elysia({ prefix: "/reports" })
  .post(
    "/",
    async ({ body, userId, set }) => {
      if (!userId) {
        set.status = 401;
        return { error: "Unauthorized" };
      }

      const cleanReasons = Array.isArray(body.reasons)
        ? body.reasons.map((r) => String(r).trim()).filter(Boolean).slice(0, 8)
        : [];
      const combinedReason = (body.reason || "").trim() || cleanReasons.join(", ");

      if (!combinedReason) {
        set.status = 400;
        return { error: "Please select or enter at least one report reason" };
      }

      try {
        const report = await db.report.create({
          data: {
            type: body.type,
            targetId: body.targetId,
            reason: combinedReason.slice(0, 500),
            reasons: cleanReasons,
            reporterId: userId,
          },
        });

        const admins = await db.user.findMany({
          where: { role: "ADMIN", id: { not: userId } },
          select: { id: true },
        });
        if (admins.length > 0) {
          const targetLabel =
            body.type === "SUBREDDIT" ? "community" : body.type === "COMMENT" ? "comment" : "post";
          await db.notification.createMany({
            data: admins.map((a) => ({
              type: "NEW_REPORT",
              userId: a.id,
              actorId: userId,
              postId: body.type === "POST" ? body.targetId : null,
              subredditId: body.type === "SUBREDDIT" ? body.targetId : null,
              message: `New ${targetLabel} report: ${combinedReason.slice(0, 80)}`,
            })),
          });
        }

        return { message: "Report submitted", report };
      } catch {
        set.status = 500;
        return { error: "Could not create report" };
      }
    },
    {
      body: t.Object({
        type: t.Union([t.Literal("POST"), t.Literal("COMMENT"), t.Literal("SUBREDDIT")]),
        targetId: t.String({ minLength: 1 }),
        reason: t.Optional(t.String()),
        reasons: t.Optional(t.Array(t.String())),
      }),
    }
  )
  .get("/", async ({ userId, userRole, set }) => {
    if (!userId || userRole !== "ADMIN") {
      set.status = 403;
      return { error: "Forbidden" };
    }

    return await db.report.findMany({
      include: { reporter: { select: { username: true } } },
      orderBy: { createdAt: "desc" },
    });
  });
