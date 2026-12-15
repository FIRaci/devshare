import { db } from "../db";
import { buildPostSearchText } from "./embedding-client";

/**
 * Read-only post queries used by the AI assistant (listing by time/community/tag and
 * "highlights" ranking). Every query respects private-community visibility.
 */

export interface Viewer {
  userId?: string;
  userRole?: string;
}

export interface PostBrief {
  id: string;
  title: string;
  snippet: string;
  community: string;
  communityMembers: number;
  author: string;
  createdAt: string;
  likes: number; // up - down
  comments: number;
  tags: string[];
  score?: number;
}

export type ListSort = "new" | "top" | "comments" | "hot";

const POST_SELECT = {
  id: true,
  title: true,
  content: true,
  tags: true,
  createdAt: true,
  author: { select: { username: true } },
  subreddit: { select: { name: true, _count: { select: { subscribers: true } } } },
  _count: { select: { comments: true } },
  votes: { select: { type: true } },
} as const;

export async function getVisiblePrivateSubIds(viewer: Viewer): Promise<Set<string>> {
  if (!viewer.userId || viewer.userRole === "ADMIN") return new Set();
  const rows = await db.subreddit.findMany({
    where: {
      isPrivate: true,
      OR: [
        { creatorId: viewer.userId },
        { moderators: { some: { id: viewer.userId } } },
        { subscribers: { some: { userId: viewer.userId } } },
      ],
    },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

/** Prisma filter for the communities the viewer may read. */
function subredditVisibility(viewer: Viewer, visibleIds: Set<string>, name?: string): any {
  if (viewer.userRole === "ADMIN") return name ? { name } : undefined;
  return {
    ...(name ? { name } : {}),
    OR: [{ isPrivate: false }, ...(visibleIds.size > 0 ? [{ id: { in: Array.from(visibleIds) } }] : [])],
  };
}

/**
 * Highlight score: engagement (net likes + 1.5 x comments) scaled up by community size.
 * Community factor grows logarithmically so big communities lead but cannot drown out the rest.
 */
export function highlightScore(likes: number, comments: number, members: number): number {
  return (likes + 1.5 * comments) * (1 + 0.25 * Math.log(1 + members));
}

function toBrief(row: any, snippetLen = 400): PostBrief {
  let up = 0;
  let down = 0;
  for (const v of row.votes as Array<{ type: string }>) v.type === "UP" ? up++ : down++;
  const members = row.subreddit._count.subscribers as number;
  const likes = up - down;
  const comments = row._count.comments as number;
  return {
    id: row.id,
    title: row.title,
    snippet: buildPostSearchText({ title: "", content: row.content, tags: [] }).slice(0, snippetLen),
    community: row.subreddit.name,
    communityMembers: members,
    author: row.author.username,
    createdAt: (row.createdAt as Date).toISOString(),
    likes,
    comments,
    tags: row.tags || [],
    score: highlightScore(likes, comments, members),
  };
}

/** Posts by id (search hits), keeping the input order and dropping anything not visible to the viewer. */
export async function getPostBriefsByIds(ids: string[], viewer: Viewer): Promise<PostBrief[]> {
  if (ids.length === 0) return [];
  const visible = await getVisiblePrivateSubIds(viewer);
  const rows = await db.post.findMany({
    where: { id: { in: ids }, status: "APPROVED", subreddit: subredditVisibility(viewer, visible) },
    select: POST_SELECT,
  });
  const byId = new Map(rows.map((r) => [r.id, toBrief(r)]));
  return ids.map((id) => byId.get(id)).filter((b): b is PostBrief => Boolean(b));
}

export async function listPostBriefs(
  viewer: Viewer,
  opts: { sort: ListSort; sinceHours?: number; subreddit?: string; tag?: string; limit?: number }
): Promise<PostBrief[]> {
  const visible = await getVisiblePrivateSubIds(viewer);
  const where: any = { status: "APPROVED" };
  const subFilter = subredditVisibility(viewer, visible, opts.subreddit);
  if (subFilter) where.subreddit = subFilter;
  if (opts.tag) where.tags = { has: opts.tag.toLowerCase() };
  if (opts.sinceHours && opts.sinceHours > 0) {
    where.createdAt = { gte: new Date(Date.now() - opts.sinceHours * 3600_000) };
  }

  // Ranking needs vote/comment counts, so rank a bounded recent window in memory.
  const rows = await db.post.findMany({ where, select: POST_SELECT, orderBy: { createdAt: "desc" }, take: 300 });
  const briefs = rows.map((r) => toBrief(r));
  const key: Record<ListSort, (b: PostBrief) => number> = {
    new: (b) => Date.parse(b.createdAt),
    top: (b) => b.likes,
    comments: (b) => b.comments,
    hot: (b) => b.score ?? 0,
  };
  briefs.sort((a, b) => key[opts.sort](b) - key[opts.sort](a));
  return briefs.slice(0, Math.min(Math.max(opts.limit ?? 8, 1), 15));
}

/**
 * Today's highlights (optionally for one community). Starts at 24h and widens to 72h then 7 days
 * until at least 3 posts qualify, so quiet communities still get a useful digest.
 */
export async function getHighlights(
  viewer: Viewer,
  subreddit?: string
): Promise<{ windowHours: number; posts: PostBrief[] }> {
  let last = { windowHours: 24, posts: [] as PostBrief[] };
  for (const windowHours of [24, 72, 168]) {
    const posts = await listPostBriefs(viewer, { sort: "hot", sinceHours: windowHours, subreddit, limit: 10 });
    last = { windowHours, posts };
    if (posts.length >= 3) break;
  }
  return last;
}

export async function getPostDetail(id: string, viewer: Viewer): Promise<(PostBrief & { content: string; topComments: string[] }) | null> {
  const visible = await getVisiblePrivateSubIds(viewer);
  const row = await db.post.findFirst({
    where: { id, status: "APPROVED", subreddit: subredditVisibility(viewer, visible) },
    select: {
      ...POST_SELECT,
      comments: { select: { content: true }, orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!row) return null;
  return {
    ...toBrief(row),
    content: buildPostSearchText({ title: "", content: row.content, tags: [] }).slice(0, 3000),
    topComments: (row.comments as Array<{ content: string }>).map((c) => c.content.slice(0, 300)),
  };
}
