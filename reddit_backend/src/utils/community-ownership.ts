import type { Prisma } from "@prisma/client";

export function isPrismaError(err: unknown, code: string): boolean {
  return Boolean(err && typeof err === "object" && (err as { code?: string }).code === code);
}

export function isPrismaNotFound(err: unknown): boolean {
  return isPrismaError(err, "P2025");
}

export function isPrismaFkError(err: unknown): boolean {
  return isPrismaError(err, "P2003");
}

export function isPrismaUniqueError(err: unknown): boolean {
  return isPrismaError(err, "P2002");
}

/**
 * Transfers ownership of a community when its creator leaves or is deleted.
 * Priority:
 * 1. First existing moderator (excluding `excludeUserId`)
 * 2. Earliest active subscriber (excluding `excludeUserId`)
 * 3. Earliest platform ADMIN (excluding `excludeUserId`)
 * 4. null if no other user exists
 */
export async function transferSubredditOwnership(
  tx: Prisma.TransactionClient,
  subredditId: string,
  excludeUserId: string,
  reason: "CREATOR_DELETED" | "CREATOR_LEFT"
): Promise<{ newOwnerId: string | null; subredditName: string }> {
  const sub = await tx.subreddit.findUnique({
    where: { id: subredditId },
    select: {
      id: true,
      name: true,
      moderators: {
        where: { id: { not: excludeUserId } },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });

  if (!sub) return { newOwnerId: null, subredditName: "" };

  let nextOwnerId: string | null = sub.moderators[0]?.id ?? null;

  if (!nextOwnerId) {
    const earliestSub = await tx.subscription.findFirst({
      where: { subredditId: sub.id, userId: { not: excludeUserId } },
      orderBy: { createdAt: "asc" },
      select: { userId: true },
    });
    nextOwnerId = earliestSub?.userId ?? null;
  }

  if (!nextOwnerId) {
    const adminUser = await tx.user.findFirst({
      where: { role: "ADMIN", id: { not: excludeUserId } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    nextOwnerId = adminUser?.id ?? null;
  }

  await tx.subreddit.update({
    where: { id: sub.id },
    data: {
      creatorId: nextOwnerId,
      moderators: {
        disconnect: { id: excludeUserId },
        ...(nextOwnerId ? { connect: { id: nextOwnerId } } : {}),
      },
    },
  });

  if (nextOwnerId) {
    await tx.subscription.upsert({
      where: { userId_subredditId: { userId: nextOwnerId, subredditId: sub.id } },
      update: {},
      create: { userId: nextOwnerId, subredditId: sub.id },
    });

    await tx.notification.create({
      data: {
        type: "MOD_ACTION",
        userId: nextOwnerId,
        subredditId: sub.id,
        message:
          reason === "CREATOR_DELETED"
            ? `You are now the owner of d/${sub.name} because the previous owner's account was removed`
            : `You are now the owner of d/${sub.name} because the previous owner left the community`,
      },
    });
  }

  return { newOwnerId: nextOwnerId, subredditName: sub.name };
}
