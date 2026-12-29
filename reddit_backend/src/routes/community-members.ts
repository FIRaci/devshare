import { Router } from "express";
import { z } from "zod";
import { db, invalidateCache } from "../db";
import {
  formatRestrictionSummary,
  isSubAdmin,
  notifyMemberModAction,
} from "../utils/community-moderation";
import { asyncHandler, validateBody } from "../utils/validate";

async function loadSubForAdmin(name: string) {
  return db.subreddit.findUnique({
    where: { name },
    include: { moderators: { select: { id: true } } },
  });
}

function canManageTarget(params: {
  actorId: string;
  actorRole: string | undefined;
  sub: { creatorId: string | null; moderators: Array<{ id: string }> };
  targetId: string;
}): string | null {
  const { actorId, actorRole, sub, targetId } = params;
  if (actorId === targetId) return "You cannot perform this action on yourself";
  if (targetId === sub.creatorId) return "Cannot moderate the community owner";

  const isSiteAdmin = actorRole === "ADMIN";
  const isOwner = sub.creatorId === actorId;
  const targetIsMod = sub.moderators.some((m) => m.id === targetId);
  if (targetIsMod && !isOwner && !isSiteAdmin) {
    return "Only the community owner or site admin can moderate a moderator";
  }
  return null;
}

const roleSchema = z.object({
  role: z.enum(["MODERATOR", "MEMBER"]),
});

const restrictionSchema = z.object({
  canPost: z.boolean().optional(),
  canComment: z.boolean().optional(),
  canVote: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  isBanned: z.boolean().optional(),
  durationHours: z.number().min(1).max(8760).nullable().optional(),
  reason: z.string().max(200).optional(),
});

const kickSchema = z
  .object({
    reason: z.string().max(200).optional(),
  })
  .optional();

export const communityMemberRoutes = Router();

communityMemberRoutes.get(
  "/:name/members",
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const sub = await db.subreddit.findUnique({
      where: { name: req.params.name },
      include: {
        creator: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
        moderators: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
        subscribers: {
          include: {
            user: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        },
        memberStates: {
          include: {
            user: { select: { id: true, username: true, avatarColor: true, avatarUrl: true, karma: true } },
          },
        },
      },
    });
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });

    if (sub.isPrivate) {
      const isMem = Boolean(userId && sub.subscribers.some((s) => s.user.id === userId));
      if (!isMem && !isSubAdmin(sub, userId, userRole)) {
        return res.status(403).json({ error: "Private community members are hidden from non-members" });
      }
    }

    const now = Date.now();
    const stateMap = new Map(sub.memberStates.map((st) => [st.userId, st]));
    const modIds = new Set(sub.moderators.map((m) => m.id));
    const seen = new Set<string>();

    const formatRestrictions = (uid: string) => {
      const st = stateMap.get(uid);
      if (!st) {
        return {
          canPost: true,
          canComment: true,
          canVote: true,
          requireApproval: false,
          isBanned: false,
          mutedUntil: null,
          reason: null,
        };
      }
      const expired = Boolean(st.mutedUntil && st.mutedUntil.getTime() <= now);
      return {
        canPost: expired ? true : st.canPost,
        canComment: expired ? true : st.canComment,
        canVote: expired ? true : st.canVote,
        requireApproval: expired ? false : st.requireApproval,
        isBanned: st.isBanned,
        mutedUntil: expired ? null : st.mutedUntil,
        reason: st.reason,
      };
    };

    const members = sub.subscribers.map((s) => {
      seen.add(s.user.id);
      return {
        ...s.user,
        role: s.user.id === sub.creator?.id ? "OWNER" : modIds.has(s.user.id) ? "MODERATOR" : "MEMBER",
        joinedAt: s.createdAt,
        isMember: true,
        restrictions: formatRestrictions(s.user.id),
      };
    });

    for (const st of sub.memberStates) {
      if (seen.has(st.userId)) continue;
      const r = formatRestrictions(st.userId);
      const hasAny = r.isBanned || !r.canPost || !r.canComment || !r.canVote || r.requireApproval;
      if (!hasAny) continue;
      members.push({
        ...st.user,
        role: "NONE",
        joinedAt: st.createdAt,
        isMember: false,
        restrictions: r,
      });
    }

    const rankWeight = (role: string) => (role === "OWNER" ? 0 : role === "MODERATOR" ? 1 : role === "MEMBER" ? 2 : 3);
    members.sort((a, b) => rankWeight(a.role) - rankWeight(b.role));
    return res.json(members);
  })
);

communityMemberRoutes.patch(
  "/:name/members/:memberId/role",
  validateBody(roleSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, memberId } = req.params;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await loadSubForAdmin(name);
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (sub.creatorId !== userId && userRole !== "ADMIN") {
      return res.status(403).json({ error: "Only the community owner or site admin can change member roles" });
    }
    if (memberId === sub.creatorId) {
      return res.status(400).json({ error: "Cannot change the community owner role" });
    }

    const target = await db.user.findUnique({ where: { id: memberId } });
    if (!target) return res.status(404).json({ error: "User not found" });

    await db.$transaction(async (tx) => {
      await tx.subreddit.update({
        where: { id: sub.id },
        data: {
          moderators: body.role === "MODERATOR" ? { connect: { id: memberId } } : { disconnect: { id: memberId } },
        },
      });
      if (body.role === "MODERATOR") {
        await tx.subscription.upsert({
          where: { userId_subredditId: { userId: memberId, subredditId: sub.id } },
          update: {},
          create: { userId: memberId, subredditId: sub.id },
        });
      }
    });
    invalidateCache("subs:");

    await notifyMemberModAction({
      targetUserId: memberId,
      actorId: userId,
      subredditId: sub.id,
      message:
        body.role === "MODERATOR"
          ? `You were promoted to Moderator in d/${sub.name}`
          : `Your Moderator role in d/${sub.name} was changed to Member`,
    });

    return res.json({ message: `Updated u/${target.username} role to ${body.role}` });
  })
);

communityMemberRoutes.patch(
  "/:name/members/:memberId/restrictions",
  validateBody(restrictionSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, memberId } = req.params;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await loadSubForAdmin(name);
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) return res.status(403).json({ error: "Forbidden" });

    const denyReason = canManageTarget({ actorId: userId, actorRole: userRole, sub, targetId: memberId });
    if (denyReason) return res.status(403).json({ error: denyReason });

    const isBanned = Boolean(body.isBanned);
    const canPost = isBanned ? false : body.canPost !== false;
    const canComment = isBanned ? false : body.canComment !== false;
    const canVote = isBanned ? false : body.canVote !== false;
    const requireApproval = Boolean(body.requireApproval);
    const reason = body.reason?.trim() || null;
    const mutedUntil =
      !isBanned && body.durationHours && body.durationHours > 0
        ? new Date(Date.now() + body.durationHours * 3_600_000)
        : null;

    const isUnrestricted = !isBanned && canPost && canComment && canVote && !requireApproval;

    if (isUnrestricted) {
      await db.communityMemberState.deleteMany({
        where: { subredditId: sub.id, userId: memberId },
      });
    } else {
      await db.$transaction(async (tx) => {
        await tx.communityMemberState.upsert({
          where: { subredditId_userId: { subredditId: sub.id, userId: memberId } },
          create: {
            subredditId: sub.id,
            userId: memberId,
            canPost,
            canComment,
            canVote,
            requireApproval,
            isBanned,
            mutedUntil,
            reason,
            updatedById: userId,
          },
          update: {
            canPost,
            canComment,
            canVote,
            requireApproval,
            isBanned,
            mutedUntil,
            reason,
            updatedById: userId,
          },
        });

        if (isBanned) {
          await tx.post.deleteMany({
            where: { subredditId: sub.id, authorId: memberId, status: "PENDING" },
          });
          await tx.communityJoinRequest.deleteMany({
            where: { subredditId: sub.id, userId: memberId, status: "PENDING" },
          });
          await tx.subscription.deleteMany({
            where: { subredditId: sub.id, userId: memberId },
          });
          await tx.subreddit.update({
            where: { id: sub.id },
            data: { moderators: { disconnect: { id: memberId } } },
          });
        }
      });
    }

    invalidateCache("subs:");

    const summary = formatRestrictionSummary({
      canPost,
      canComment,
      canVote,
      requireApproval,
      isBanned,
      mutedUntil,
    });
    const reasonSuffix = reason ? ` (${reason})` : "";
    await notifyMemberModAction({
      targetUserId: memberId,
      actorId: userId,
      subredditId: sub.id,
      message: isUnrestricted
        ? `Your restrictions in d/${sub.name} were cleared`
        : `Moderation update in d/${sub.name}: ${summary}${reasonSuffix}`,
    });

    return res.json({ message: summary, isBanned, canPost, canComment, canVote, requireApproval, mutedUntil });
  })
);

communityMemberRoutes.post(
  "/:name/members/:memberId/kick",
  validateBody(kickSchema),
  asyncHandler(async (req, res) => {
    const { userId, userRole } = req;
    const { name, memberId } = req.params;
    const body = req.body;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const sub = await loadSubForAdmin(name);
    if (!sub) return res.status(404).json({ error: "Subreddit not found" });
    if (!isSubAdmin(sub, userId, userRole)) return res.status(403).json({ error: "Forbidden" });

    const denyReason = canManageTarget({ actorId: userId, actorRole: userRole, sub, targetId: memberId });
    if (denyReason) return res.status(403).json({ error: denyReason });

    await db.$transaction(async (tx) => {
      await tx.post.deleteMany({
        where: { subredditId: sub.id, authorId: memberId, status: "PENDING" },
      });
      await tx.communityJoinRequest.deleteMany({
        where: { subredditId: sub.id, userId: memberId, status: "PENDING" },
      });
      await tx.subscription.deleteMany({
        where: { subredditId: sub.id, userId: memberId },
      });
      await tx.subreddit.update({
        where: { id: sub.id },
        data: { moderators: { disconnect: { id: memberId } } },
      });
    });

    invalidateCache("subs:");
    const reasonText = body?.reason?.trim();
    await notifyMemberModAction({
      targetUserId: memberId,
      actorId: userId,
      subredditId: sub.id,
      message: `You were removed from d/${sub.name}${reasonText ? `: ${reasonText}` : ""}`,
    });

    return res.json({ message: "Member removed from community" });
  })
);
