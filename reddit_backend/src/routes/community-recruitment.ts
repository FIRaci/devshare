import { Elysia, t } from "elysia";
import { db, invalidateCache } from "../db";
import { isSubAdmin } from "../utils/community-moderation";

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

export const communityRecruitmentRoutes = new Elysia()
  .get("/my-join-requests", async ({ userId }) => {
    if (!userId) return [];
    const rows = await db.communityJoinRequest.findMany({
      where: { userId, status: "PENDING" },
      select: { subredditId: true, status: true, subreddit: { select: { name: true } } },
    });
    return rows.map((r) => ({ subredditId: r.subredditId, status: r.status, name: r.subreddit.name }));
  })

  .get("/:name/join-requests", async ({ params: { name }, userId, userRole, set }: any) => {
    if (!userId) {
      set.status = 401;
      return { error: "Unauthorized" };
    }
    const sub = await db.subreddit.findUnique({
      where: { name },
      include: { moderators: { select: { id: true } } },
    });
    if (!sub) {
      set.status = 404;
      return { error: "Subreddit not found" };
    }
    if (!isSubAdmin(sub, userId, userRole)) {
      set.status = 403;
      return { error: "Forbidden: Community moderator or admin required" };
    }

    return db.communityJoinRequest.findMany({
      where: { subredditId: sub.id, status: "PENDING" },
      include: {
        user: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  })

  .post(
    "/:name/join-requests/:requestId/review",
    async ({ params: { name, requestId }, body, userId, userRole, set }: any) => {
      if (!userId) {
        set.status = 401;
        return { error: "Unauthorized" };
      }
      const sub = await db.subreddit.findUnique({
        where: { name },
        include: { moderators: { select: { id: true } } },
      });
      if (!sub) {
        set.status = 404;
        return { error: "Subreddit not found" };
      }
      if (!isSubAdmin(sub, userId, userRole)) {
        set.status = 403;
        return { error: "Forbidden: Community moderator or admin required" };
      }

      const reqRow = await db.communityJoinRequest.findFirst({
        where: { id: requestId, subredditId: sub.id },
      });
      if (!reqRow) {
        set.status = 404;
        return { error: "Application not found" };
      }
      if (reqRow.status !== "PENDING") {
        set.status = 400;
        return { error: `Application has already been ${reqRow.status.toLowerCase()}` };
      }

      const nextStatus = body.action === "APPROVE" ? "APPROVED" : "REJECTED";

      await db.$transaction(async (tx) => {
        await tx.communityJoinRequest.update({
          where: { id: reqRow.id },
          data: {
            status: nextStatus,
            note: body.reason?.trim() || null,
            reviewedById: userId,
            reviewedAt: new Date(),
          },
        });

        if (nextStatus === "APPROVED") {
          await tx.subscription.upsert({
            where: { userId_subredditId: { userId: reqRow.userId, subredditId: sub.id } },
            update: {},
            create: { userId: reqRow.userId, subredditId: sub.id },
          });
        }
      });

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
      return { status: nextStatus, message: `Application ${nextStatus.toLowerCase()}` };
    },
    {
      body: t.Object({
        action: t.Union([t.Literal("APPROVE"), t.Literal("REJECT")]),
        reason: t.Optional(t.String({ maxLength: 200 })),
      }),
    }
  );
