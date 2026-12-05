import { db } from "../db";

export interface EffectiveMemberState {
  isBanned: boolean;
  canPost: boolean;
  canComment: boolean;
  canVote: boolean;
  requireApproval: boolean;
  mutedUntil: Date | null;
  reason: string | null;
}

const DEFAULT_STATE: EffectiveMemberState = {
  isBanned: false,
  canPost: true,
  canComment: true,
  canVote: true,
  requireApproval: false,
  mutedUntil: null,
  reason: null,
};

export function isSubAdmin(
  sub: { creatorId: string | null; moderators?: Array<{ id: string }> },
  userId: string | null,
  userRole: string | null
): boolean {
  if (!userId) return false;
  if (userRole === "ADMIN" || sub.creatorId === userId) return true;
  return Boolean(sub.moderators?.some((m) => m.id === userId));
}

/**
 * Resolves a user's active restrictions in a community, automatically honoring timed mute expiration.
 */
export async function getEffectiveMemberState(
  subredditId: string,
  userId: string
): Promise<EffectiveMemberState> {
  const row = await db.communityMemberState.findUnique({
    where: { subredditId_userId: { subredditId, userId } },
  });
  if (!row) return { ...DEFAULT_STATE };

  const muteExpired = Boolean(row.mutedUntil && row.mutedUntil.getTime() <= Date.now());
  if (muteExpired && !row.isBanned) {
    // Auto-clear expired timed mute
    await db.communityMemberState
      .update({
        where: { id: row.id },
        data: { canPost: true, canComment: true, canVote: true, requireApproval: false, mutedUntil: null },
      })
      .catch(() => {});
    return { ...DEFAULT_STATE };
  }

  return {
    isBanned: row.isBanned,
    canPost: muteExpired ? true : row.canPost,
    canComment: muteExpired ? true : row.canComment,
    canVote: muteExpired ? true : row.canVote,
    requireApproval: muteExpired ? false : row.requireApproval,
    mutedUntil: muteExpired ? null : row.mutedUntil,
    reason: row.reason,
  };
}

export function formatRestrictionSummary(state: {
  canPost: boolean;
  canComment: boolean;
  canVote: boolean;
  requireApproval: boolean;
  isBanned: boolean;
  mutedUntil?: Date | null;
}): string {
  if (state.isBanned) return "Banned from community";
  const parts: string[] = [];
  if (!state.canPost) parts.push("Posting disabled");
  if (!state.canComment) parts.push("Commenting disabled");
  if (!state.canVote) parts.push("Voting disabled");
  if (state.requireApproval) parts.push("Posts require manual approval");
  if (parts.length === 0) return "Restrictions cleared";
  if (state.mutedUntil) {
    parts.push(`until ${state.mutedUntil.toLocaleDateString()}`);
  }
  return parts.join(", ");
}

export async function notifyMemberModAction(params: {
  targetUserId: string;
  actorId: string;
  subredditId: string;
  message: string;
}): Promise<void> {
  if (params.targetUserId === params.actorId) return;
  await db.notification
    .create({
      data: {
        type: "MOD_ACTION",
        userId: params.targetUserId,
        actorId: params.actorId,
        subredditId: params.subredditId,
        message: params.message.slice(0, 180),
      },
    })
    .catch(() => {});
}
