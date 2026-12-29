import { Router } from "express";
import { z } from "zod";
import { db, invalidateCache } from "../db";
import { isSubAdmin } from "../utils/community-moderation";
import { asyncHandler, validateBody } from "../utils/validate";

export interface CommunityRuleInput {
  id?: string;
  title: string;
  description?: string;
}

export function sanitizeRules(input: unknown): Array<{ id: string; title: string; description: string }> {
  if (!Array.isArray(input)) return [];
  const out: Array<{ id: string; title: string; description: string }> = [];
  for (let i = 0; i < input.length && out.length < 10; i++) {
    const raw = input[i] as CommunityRuleInput | null;
    if (!raw || typeof raw !== "object") continue;
    const title = String(raw.title || "").trim().slice(0, 100);
    if (!title) continue;
    const description = String(raw.description || "").trim().slice(0, 300);
    out.push({
      id: String(raw.id || `rule-${i + 1}-${Date.now()}`).slice(0, 40),
      title,
      description,
    });
  }
  return out;
}

export function sanitizeJoinQuestions(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of input) {
    if (typeof q !== "string") continue;
    const clean = q.trim().slice(0, 200);
    if (clean.length >= 3 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
      if (out.length >= 5) break;
    }
  }
  return out;
}

const reviewRequestSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().max(200).optional(),
});

export const communityRecruitmentRoutes = Router();

communityRecruitmentRoutes.get(
  "/my-join-requests",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.json([]);
    const rows = await db.communityJoinRequest.findMany({
      where: { userId, status: "PENDING" },
      select: { subredditId: true, status: true, subreddit: { select: { name: true } } },
    });
    return res.json(rows.map((r) => ({ subredditId: r.subredditId, status: r.status, name: r.subreddit.name })));
  })
);

communityRecruitmentRoutes.get(
  "/:name/join-requests",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const name = req.params.name;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) {
      return res.status(403).json({ error: "Forbidden: Community moderator or admin required" });
    }

    const list = await db.communityJoinRequest.findMany({
      where: { subredditId: sub.id, status: "PENDING" },
      include: {
        user: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(list);
  })
);

communityRecruitmentRoutes.post(
  "/:name/join-requests/:requestId/review",
  validateBody(reviewRequestSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, requestId } = req.params;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) {
      return res.status(403).json({ error: "Forbidden: Community moderator or admin required" });
    }

    const reqRow = await db.communityJoinRequest.findFirst({
      where: { id: requestId, subredditId: sub.id },
    });
    if (!reqRow) return res.status(404).json({ error: "Application was withdrawn or no longer exists" });
    if (reqRow.status !== "PENDING") {
      return res.status(409).json({
        error: `Application was already ${reqRow.status.toLowerCase()} by another moderator`,
        alreadyReviewed: true,
      });
    }

    const nextStatus = body.action === "APPROVE" ? "APPROVED" : "REJECTED";

    const claimed = await db.$transaction(async (tx) => {
      const upd = await tx.communityJoinRequest.updateMany({
        where: { id: reqRow.id, status: "PENDING" },
        data: {
          status: nextStatus,
          note: body.reason?.trim() || null,
          reviewedById: userId,
          reviewedAt: new Date(),
        },
      });
      if (upd.count === 0) return false;

      if (nextStatus === "APPROVED") {
        await tx.subscription.upsert({
          where: { userId_subredditId: { userId: reqRow.userId, subredditId: sub.id } },
          update: {},
          create: { userId: reqRow.userId, subredditId: sub.id },
        });
      }
      return true;
    });

    if (!claimed) {
      const current = await db.communityJoinRequest.findUnique({ where: { id: reqRow.id }, select: { status: true } });
      if (!current) {
        return res.status(404).json({ error: "Application was withdrawn by the user" });
      }
      return res.status(409).json({
        error: `Application was already ${current.status.toLowerCase()} by another moderator`,
        alreadyReviewed: true,
      });
    }

    if (reqRow.userId !== userId) {
      await db.notification.create({
        data: {
          type: nextStatus === "APPROVED" ? "JOIN_REQUEST_APPROVED" : "JOIN_REQUEST_REJECTED",
          userId: reqRow.userId,
          actorId: userId,
          subredditId: sub.id,
          message:
            nextStatus === "APPROVED"
              ? `Welcome! Your application to join d/${sub.name} was approved`
              : `Your request to join d/${sub.name} was declined${body.reason?.trim() ? `: ${body.reason.trim()}` : ""}`,
        },
      });
    }

    invalidateCache("subs:");
    return res.json({ status: nextStatus, message: `Application ${nextStatus.toLowerCase()}` });
  })
);
