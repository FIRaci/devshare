import { db } from "../db";

/**
 * Resolve repository by owner username (case-insensitive) and repo name,
 * enforcing private visibility checks against the requesting userId.
 */
export async function resolveRepoAccess(
  owner: string,
  repoName: string,
  userId?: string
) {
  const ownerUser = await db.user.findFirst({
    where: { username: { equals: owner, mode: "insensitive" } },
    select: { id: true, username: true, avatarUrl: true, avatarColor: true }
  });
  if (!ownerUser) return { error: "Owner not found", status: 404 as const };

  const repo = await db.repository.findUnique({
    where: { ownerId_name: { ownerId: ownerUser.id, name: repoName } },
    include: {
      owner: { select: { id: true, username: true, avatarUrl: true, avatarColor: true } },
      branches: true,
      _count: { select: { commits: true, files: true } },
      starredBy: userId ? { where: { userId }, select: { userId: true } } : false
    }
  });
  if (!repo) return { error: "Repository not found", status: 404 as const };

  if (repo.isPrivate && repo.ownerId !== userId) {
    return { error: "Repository is private", status: 403 as const };
  }

  return { ownerUser, repo };
}

/**
 * Validate and normalize repository file paths to prevent traversal or empty paths.
 */
export function sanitizeRepoFilePath(rawPath: string): string | null {
  const cleaned = rawPath.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!cleaned || cleaned.includes("..") || cleaned.startsWith(".git/")) {
    return null;
  }
  return cleaned;
}
