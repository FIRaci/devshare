import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { asyncHandler, validateBody } from "../utils/validate";

const createReportSchema = z.object({
  type: z.enum(["POST", "COMMENT", "SUBREDDIT"]),
  targetId: z.string().min(1),
  reason: z.string().optional(),
  reasons: z.array(z.string()).optional(),
});

export const reportRoutes = Router();

reportRoutes.post(
  "/",
  validateBody(createReportSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { type, targetId, reason, reasons } = req.body;
    const cleanReasons = Array.isArray(reasons)
      ? reasons.map((r: string) => String(r).trim()).filter(Boolean).slice(0, 8)
      : [];
    const combinedReason = (reason || "").trim() || cleanReasons.join(", ");

    if (!combinedReason) {
      return res.status(400).json({ error: "Please select or enter at least one report reason" });
    }

    // Verify target still exists before creating a report (prevents orphan reports on deleted items)
    if (type === "POST") {
      const exists = await db.post.findUnique({ where: { id: targetId }, select: { id: true } });
      if (!exists) return res.status(404).json({ error: "This post was already deleted" });
    } else if (type === "COMMENT") {
      const exists = await db.comment.findUnique({ where: { id: targetId }, select: { id: true } });
      if (!exists) return res.status(404).json({ error: "This comment was already deleted" });
    } else if (type === "SUBREDDIT") {
      const exists = await db.subreddit.findUnique({ where: { id: targetId }, select: { id: true } });
      if (!exists) return res.status(404).json({ error: "This community was already deleted" });
    }

    const duplicate = await db.report.findFirst({
      where: { reporterId: userId, type, targetId, resolved: false },
      select: { id: true },
    });
    if (duplicate) {
      return res.status(409).json({ error: "You already have a pending report for this content" });
    }

    try {
      const report = await db.report.create({
        data: {
          type,
          targetId,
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
        const targetLabel = type === "SUBREDDIT" ? "community" : type === "COMMENT" ? "comment" : "post";
        await db.notification.createMany({
          data: admins.map((a) => ({
            type: "NEW_REPORT",
            userId: a.id,
            actorId: userId,
            postId: type === "POST" ? targetId : null,
            subredditId: type === "SUBREDDIT" ? targetId : null,
            message: `New ${targetLabel} report: ${combinedReason.slice(0, 80)}`,
          })),
        });
      }

      return res.json({ message: "Report submitted", report });
    } catch {
      return res.status(500).json({ error: "Could not create report" });
    }
  })
);

reportRoutes.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.userId || req.userRole !== "ADMIN") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const reports = await db.report.findMany({
      include: { reporter: { select: { username: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(reports);
  })
);
