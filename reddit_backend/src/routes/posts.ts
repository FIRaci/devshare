import { Elysia, t } from "elysia";
import { db, getCached, setCache, invalidateCache } from "../db";
import { searchPostIdsHybrid } from "../utils/hybrid-search";
import { enqueuePostVectorSync } from "../utils/vector-sync";
import { invalidateBm25Index } from "../utils/bm25-search";
import { fetchLinkPreview } from "../utils/link-preview-helper";
import { normalizeTag, normalizeTags } from "../utils/tag-helper";
import { getEffectiveMemberState } from "../utils/community-moderation";

export const postRoutes = new Elysia({ prefix: "/posts" })
  // GET all post + community tags with counts (excluding hidden communities from unauthorized callers)
  .get("/tags", async ({ userId, userRole }: any) => {
    if (!userId) {
      const cached = getCached<any>("tags:public");
      if (cached) return cached;
    }

    const subWhere =
      userRole === "ADMIN"
        ? {}
        : userId
          ? {
              OR: [
                { isPrivate: false },
                { creatorId: userId },
                { moderators: { some: { id: userId } } },
                { subscribers: { some: { userId } } },
              ],
            }
          : { isPrivate: false };

    const [posts, subs] = await Promise.all([
      db.post.findMany({ where: { status: "APPROVED", subreddit: subWhere }, select: { tags: true } }),
      db.subreddit.findMany({ where: subWhere, select: { tags: true } }),
    ]);

    const counts = new Map<string, { tag: string; postCount: number; communityCount: number }>();
    for (const p of posts) {
      for (const raw of p.tags || []) {
        const tag = normalizeTag(raw);
        if (!tag) continue;
        const entry = counts.get(tag) || { tag, postCount: 0, communityCount: 0 };
        entry.postCount += 1;
        counts.set(tag, entry);
      }
    }
    for (const s of subs) {
      for (const raw of s.tags || []) {
        const tag = normalizeTag(raw);
        if (!tag) continue;
        const entry = counts.get(tag) || { tag, postCount: 0, communityCount: 0 };
        entry.communityCount += 1;
        counts.set(tag, entry);
      }
    }

    const list = Array.from(counts.values()).sort(
      (a, b) => (b.postCount + b.communityCount) - (a.postCount + a.communityCount) || b.postCount - a.postCount
    );
    if (!userId) setCache("tags:public", list, 15000);
    return list;
  })

  // GET posts with optional sort, order, q, tag, and subreddit filtering (respecting private communities)
  .get("/", async ({ query, userId, userRole }: { query: { sort?: string; order?: string; q?: string; subreddit?: string; tag?: string }; userId?: string | null; userRole?: string | null }) => {
    const sort = query.sort || 'new';
    const order = (query.order === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
    const q = (query.q || '').trim();
    const subreddit = (query.subreddit || '').trim();
    const tag = normalizeTag(query.tag || '');

    if (!userId) {
      const cacheKey = `posts:pub:${subreddit || 'all'}:${tag || 'all'}:${sort}:${order}:${q}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return cached;
    }

    let visiblePrivateSubIds = new Set<string>();
    if (userId && userRole !== "ADMIN") {
      const visiblePriv = await db.subreddit.findMany({
        where: {
          isPrivate: true,
          OR: [
            { creatorId: userId },
            { moderators: { some: { id: userId } } },
            { subscribers: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      visiblePrivateSubIds = new Set(visiblePriv.map((s) => s.id));
    }

    const subFilter =
      userRole === "ADMIN"
        ? (subreddit ? { name: subreddit } : undefined)
        : {
            ...(subreddit ? { name: subreddit } : {}),
            ...(userId
              ? {
                  OR: [
                    { isPrivate: false },
                    ...(visiblePrivateSubIds.size > 0 ? [{ id: { in: Array.from(visiblePrivateSubIds) } }] : []),
                  ],
                }
              : { isPrivate: false }),
          };

    const where: any = { status: "APPROVED" };
    if (subFilter) where.subreddit = subFilter;
    if (tag) where.tags = { has: tag };

    let posts: any[] = [];
    if (q) {
      const ranked = await searchPostIdsHybrid(q, {
        subreddit,
        tag,
        visiblePrivateSubIds,
        includeAllPrivate: userRole === "ADMIN",
      });
      if (ranked.length > 0) {
        const rankedIds = ranked.map((r) => r.postId);
        const rankOrder = new Map(rankedIds.map((id, idx) => [id, idx]));
        const fetched = await db.post.findMany({
          where: { id: { in: rankedIds }, status: "APPROVED", ...(subFilter ? { subreddit: subFilter } : {}) },
          include: {
            author: {
              select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true }
            },
            subreddit: {
              include: { creator: { select: { id: true, username: true } } }
            },
            _count: {
              select: { comments: true, votes: true }
            },
            votes: {
              select: { type: true, userId: true }
            },
            bookmarks: {
              select: { userId: true }
            }
          }
        });
        fetched.sort((a, b) => (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999));
        posts = fetched;
      }
      if (!userId) {
        const cacheKey = `posts:pub:${subreddit || 'all'}:${tag || 'all'}:${sort}:${order}:${q}`;
        setCache(cacheKey, posts, 8000);
      }
      return posts;
    }

    posts = await db.post.findMany({
      where,
      include: {
        author: {
          select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true }
        },
        subreddit: {
          include: { creator: { select: { id: true, username: true } } }
        },
        _count: {
          select: { comments: true, votes: true }
        },
        votes: {
          select: { type: true, userId: true }
        },
        bookmarks: {
          select: { userId: true }
        }
      },
      orderBy: { createdAt: order }
    });

    // Score calculation helper: UP = +1, DOWN = -1
    const getScore = (votes: { type: string }[] = []) =>
      votes.reduce((acc, v) => acc + (v.type === 'UP' ? 1 : -1), 0);

    if (sort === 'top') {
      posts.sort((a, b) => {
        const diff = getScore(b.votes) - getScore(a.votes);
        return order === 'asc' ? -diff : diff;
      });
    } else if (sort === 'hot') {
      posts.sort((a, b) => {
        const scoreA = getScore(a.votes) + (a._count?.comments ?? 0) * 2;
        const scoreB = getScore(b.votes) + (b._count?.comments ?? 0) * 2;
        const diff = scoreB - scoreA;
        return order === 'asc' ? -diff : diff;
      });
    }

    if (!userId) {
      const cacheKey = `posts:pub:${subreddit || 'all'}:${tag || 'all'}:${sort}:${order}:${q}`;
      setCache(cacheKey, posts, 8000);
    }
    return posts;
  })

  // GET saved/bookmarked posts for current user (before :id to avoid route conflict)
  .get("/saved", async ({ userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const bookmarks = await db.bookmark.findMany({
      where: { userId },
      include: {
        post: {
          include: {
            author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
            subreddit: { include: { creator: { select: { id: true, username: true } } } },
            _count: { select: { comments: true, votes: true } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    });
    return bookmarks.map(b => b.post);
  })

  // GET hot and latest news highlights for the right sidebar (respecting private communities)
  .get("/highlights", async ({ userId, userRole }: any) => {
    if (!userId) {
      const cached = getCached<any>("posts:highlights:pub");
      if (cached) return cached;
    }

    const subWhere =
      userRole === "ADMIN"
        ? {}
        : userId
          ? {
              OR: [
                { isPrivate: false },
                { creatorId: userId },
                { moderators: { some: { id: userId } } },
                { subscribers: { some: { userId } } },
              ],
            }
          : { isPrivate: false };

    const recent = await db.post.findMany({
      where: { status: "APPROVED", subreddit: subWhere },
      select: {
        id: true,
        title: true,
        content: true,
        mediaUrl: true,
        mediaType: true,
        attachments: true,
        tags: true,
        createdAt: true,
        subreddit: { select: { id: true, name: true } },
        author: { select: { username: true } },
        votes: { select: { type: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    const latest = recent.slice(0, 6);
    const hasImg = (p: any) =>
      Boolean(p.mediaUrl) ||
      (Array.isArray(p.attachments) && p.attachments.some((a: any) => a?.type === "IMAGE")) ||
      /!\[[^\]]*\]\(([^)\s]+)\)/.test(p.content || "");
    const score = (p: any) =>
      (p.votes || []).reduce((acc: number, v: any) => acc + (v.type === "UP" ? 1 : -1), 0) +
      (p._count?.comments ?? 0) * 2 +
      (hasImg(p) ? 2 : 0);

    const hot = [...recent].sort((a, b) => score(b) - score(a)).slice(0, 6);
    const payload = { hot, latest };
    if (!userId) setCache("posts:highlights:pub", payload, 15000);
    return payload;
  })

  // GET single post with full comments tree
  .get("/:id", async ({ params: { id }, userId, userRole, set }: any) => {
    const post = await db.post.findUnique({
      where: { id },
      include: {
        author: {
          select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true }
        },
        subreddit: {
          include: {
            creator: { select: { id: true, username: true } },
            moderators: { select: { id: true } }
          }
        },
        votes: {
          select: { type: true, userId: true }
        },
        bookmarks: { select: { userId: true } },
        _count: { select: { comments: true, votes: true } },
        comments: {
          where: { parentId: null },
          include: {
            author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
            votes: { select: { type: true, userId: true } },
            replies: {
              include: {
                author: { select: { id: true, username: true, avatarColor: true, avatarUrl: true } },
                votes: { select: { type: true, userId: true } }
              }
            }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });
    if (!post) {
      set.status = 404;
      return { error: "Post not found" };
    }
    if (post.subreddit.isPrivate) {
      const isMod = post.subreddit.moderators.some((m) => m.id === userId);
      const isSub = userId
        ? Boolean(
            await db.subscription.findUnique({
              where: { userId_subredditId: { userId, subredditId: post.subredditId } },
            })
          )
        : false;
      const hasSubAccess =
        Boolean(userId) &&
        (userRole === "ADMIN" || post.subreddit.creatorId === userId || isMod || isSub);
      if (!hasSubAccess) {
        set.status = 403;
        return { error: "This post belongs to a private community" };
      }
    }
    if (post.status !== "APPROVED") {
      const isMod = post.subreddit.moderators.some((m) => m.id === userId);
      const canView =
        Boolean(userId) &&
        (userRole === "ADMIN" ||
          post.authorId === userId ||
          post.subreddit.creatorId === userId ||
          isMod);
      if (!canView) {
        set.status = 403;
        return { error: "This post is awaiting moderator approval" };
      }
    }
    return post;
  })

  // POST create post
  .post("/", async ({ body, userId, userRole, set }: any) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }

    const subreddit = await db.subreddit.findUnique({
      where: { id: body.subredditId },
      include: { moderators: { select: { id: true } } },
    });
    if (!subreddit) { set.status = 400; return { error: "Subreddit not found" }; }

    // Enforce business rule: user must join the community before posting
    const isMember = await db.subscription.findUnique({
      where: {
        userId_subredditId: { userId, subredditId: body.subredditId }
      }
    });
    if (!isMember) {
      set.status = 403;
      return {
        error: `You must join d/${subreddit.name} before you can post in this community`,
        requiresJoin: true,
        subredditName: subreddit.name,
        subredditId: subreddit.id
      };
    }

    try {
      let linkPreview = null;
      if (body.linkUrl) {
        linkPreview = await fetchLinkPreview(body.linkUrl);
      }

      let attachments = body.attachments ?? null;
      if (attachments && Array.isArray(attachments)) {
        attachments = await Promise.all(attachments.map(async (att: any) => {
          if (att.type === 'LINK' && att.url) {
            const preview = await fetchLinkPreview(att.url).catch(() => null);
            return { ...att, linkPreview: preview };
          }
          return att;
        }));
      }

      const isCommunityAdmin =
        userRole === "ADMIN" ||
        subreddit.creatorId === userId ||
        subreddit.moderators.some((m) => m.id === userId);

      const memberState = isCommunityAdmin
        ? null
        : await getEffectiveMemberState(subreddit.id, userId);
      if (memberState?.isBanned) {
        set.status = 403;
        return { error: `You are banned from d/${subreddit.name}` };
      }
      if (memberState && !memberState.canPost) {
        set.status = 403;
        return {
          error: `Posting is restricted for your account in d/${subreddit.name}${memberState.reason ? `: ${memberState.reason}` : ""}`,
        };
      }

      const initialStatus =
        !isCommunityAdmin && (subreddit.requirePostApproval || memberState?.requireApproval)
          ? "PENDING"
          : "APPROVED";

      const post = await db.post.create({
        data: {
          title: body.title,
          content: body.content,
          tags: normalizeTags(body.tags),
          status: initialStatus,
          authorId: userId,
          subredditId: body.subredditId,
          mediaUrl: body.mediaUrl,
          mediaType: body.mediaType,
          linkPreview: linkPreview ? linkPreview : undefined,
          attachments: attachments ? attachments : undefined,
        } as any,

        include: {
          author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
          subreddit: { include: { creator: { select: { id: true, username: true } } } },
          _count: { select: { comments: true, votes: true } },
          votes: { select: { type: true, userId: true } },
          bookmarks: { select: { userId: true } }
        }
      });

      if (initialStatus === "APPROVED") {
        const subscribers = await db.subscription.findMany({
          where: { subredditId: body.subredditId, userId: { not: userId }, user: { notifyPosts: true } }
        });
        if (subscribers.length > 0) {
          await db.notification.createMany({
            data: subscribers.map(sub => ({
              type: "POST_IN_SUBREDDIT",
              userId: sub.userId,
              actorId: userId,
              postId: post.id,
              subredditId: body.subredditId
            }))
          });
        }

        invalidateCache('posts:');
        invalidateCache('subs:');
        invalidateCache('tags:');
        enqueuePostVectorSync(post.id);
      } else {
        const modRecipientIds = Array.from(
          new Set(
            [subreddit.creatorId, ...subreddit.moderators.map((m) => m.id)].filter(
              (id): id is string => Boolean(id) && id !== userId
            )
          )
        );
        if (modRecipientIds.length > 0) {
          await db.notification.createMany({
            data: modRecipientIds.map((recipientId) => ({
              type: "POST_PENDING_APPROVAL",
              userId: recipientId,
              actorId: userId,
              postId: post.id,
              subredditId: subreddit.id,
              message: post.title.slice(0, 80),
            })),
          });
        }
      }
      return post;
    } catch (e) {
      console.error(e);
      set.status = 400;
      return { error: "Could not create post" };
    }
  }, {
    body: t.Object({
      title: t.String({ minLength: 1 }),
      content: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
      subredditId: t.String({ minLength: 1 }),
      mediaUrl: t.Optional(t.String()),
      mediaType: t.Optional(t.String()),
      linkUrl: t.Optional(t.String()),
      attachments: t.Optional(t.Array(t.Any())),
    })
  })

  .post("/:id/vote", async ({ params: { id }, body, userId, userRole, set }: any) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } },
    });
    if (!post) {
      set.status = 404;
      return { error: "Post not found" };
    }
    const isSubMod =
      userRole === "ADMIN" ||
      post.subreddit.creatorId === userId ||
      post.subreddit.moderators.some((m) => m.id === userId);
    if (!isSubMod) {
      const mState = await getEffectiveMemberState(post.subredditId, userId);
      if (mState.isBanned || !mState.canVote) {
        set.status = 403;
        return { error: `Voting is restricted for your account in d/${post.subreddit.name}` };
      }
    }

    try {
      let isNewUpvote = false;
      await db.$transaction(async (tx) => {
        const existing = await tx.vote.findUnique({
          where: { userId_postId: { userId, postId: id } }
        });

        if (existing && existing.type === body.type) {
          await tx.vote.delete({ where: { userId_postId: { userId, postId: id } } });
          return;
        }

        isNewUpvote = body.type === "UP" && (!existing || existing.type !== "UP");
        await tx.vote.upsert({
          where: { userId_postId: { userId, postId: id } },
          update: { type: body.type },
          create: { type: body.type, userId, postId: id }
        });
      });

      if (isNewUpvote && post.authorId !== userId) {
        const authorPrefs = await db.user.findUnique({
          where: { id: post.authorId },
          select: { notifyUpvotes: true },
        });
        if (authorPrefs?.notifyUpvotes !== false) {
          const existingNotif = await db.notification.findFirst({
            where: { userId: post.authorId, actorId: userId, postId: post.id, type: "POST_UPVOTED" }
          });
          if (!existingNotif) {
            await db.notification.create({
              data: {
                type: "POST_UPVOTED",
                userId: post.authorId,
                actorId: userId,
                postId: post.id,
                message: post.title.slice(0, 80),
              }
            });
          }
        }
      }
      invalidateCache("posts:");
      return { action: "voted" };
    } catch (e) {
      console.error(e);
      set.status = 400;
      return { error: "Could not vote" };
    }
  }, {
    body: t.Object({
      type: t.Enum({ UP: "UP", DOWN: "DOWN" })
    })
  })

  .post("/:id/save", async ({ params: { id }, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const post = await db.post.findUnique({ where: { id } });
    if (!post) { set.status = 404; return { error: "Post not found" }; }

    try {
      const existing = await db.bookmark.findUnique({
        where: { userId_postId: { userId, postId: id } }
      });

      if (existing) {
        await db.bookmark.delete({
          where: { userId_postId: { userId, postId: id } }
        });
        invalidateCache("posts:");
        return { saved: false };
      } else {
        await db.bookmark.create({
          data: { userId, postId: id }
        });
        invalidateCache("posts:");
        return { saved: true };
      }
    } catch (e) {
      console.error(e);
      set.status = 400;
      return { error: "Could not toggle save" };
    }
  })

  .delete("/:id", async ({ params: { id }, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const post = await db.post.findUnique({
      where: { id },
      include: { subreddit: { include: { moderators: { select: { id: true } } } } }
    });
    if (!post) { set.status = 404; return { error: "Not found" }; }

    const isMod = post.subreddit.moderators.some(m => m.id === userId);
    if (post.authorId !== userId && userRole !== "ADMIN" && !isMod) {
      set.status = 403; return { error: "Forbidden" };
    }

    try {
      await db.post.delete({ where: { id } });
      invalidateCache("posts:");
      invalidateBm25Index();
      invalidateCache("subs:");
      return { message: "Deleted" };
    } catch {
      set.status = 500; return { error: "Failed to delete" };
    }
  })

  .patch("/:id", async ({ params: { id }, body, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const post = await db.post.findUnique({ where: { id } });
    if (!post) { set.status = 404; return { error: "Not found" }; }

    if (post.authorId !== userId) {
      set.status = 403; return { error: "Forbidden" };
    }

    try {
      if (body.subredditId) {
        const newSub = await db.subreddit.findUnique({ where: { id: body.subredditId } });
        if (!newSub) { set.status = 400; return { error: "Subreddit not found" }; }
      }

      let attachments = body.attachments;
      if (attachments !== undefined && Array.isArray(attachments)) {
        attachments = await Promise.all(attachments.map(async (att: any) => {
          if (att.type === 'LINK' && att.url) {
            const preview = await fetchLinkPreview(att.url).catch(() => null);
            return { ...att, linkPreview: preview };
          }
          return att;
        }));
      }

      const updatedPost = await db.post.update({
        where: { id },
        data: {
          title: body.title !== undefined ? body.title : undefined,
          content: body.content !== undefined ? body.content : undefined,
          tags: body.tags !== undefined ? normalizeTags(body.tags) : undefined,
          subredditId: body.subredditId !== undefined ? body.subredditId : undefined,
          attachments: body.attachments !== undefined ? attachments : undefined,
          mediaUrl: body.attachments !== undefined ? null : undefined,
          mediaType: body.attachments !== undefined ? null : undefined,
        },
        include: {
          author: { select: { id: true, username: true, karma: true, avatarColor: true, avatarUrl: true } },
          subreddit: { include: { creator: { select: { id: true, username: true } } } },
          _count: { select: { comments: true, votes: true } },
          votes: { select: { type: true, userId: true } },
          bookmarks: { select: { userId: true } }
        }
      });
      invalidateCache('posts:');
      invalidateCache('subs:');
      invalidateCache('tags:');
      enqueuePostVectorSync(updatedPost.id);
      return updatedPost;
    } catch {
      set.status = 500; return { error: "Failed to edit" };
    }
  }, {
    body: t.Object({
      title: t.Optional(t.String({ minLength: 1 })),
      content: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
      attachments: t.Optional(t.Array(t.Any())),
      subredditId: t.Optional(t.String()),
    })
  })

  .patch("/:id/note", async ({ params: { id }, body, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    if (userRole !== "ADMIN") { set.status = 403; return { error: "Forbidden" }; }

    try {
      const post = await db.post.update({
        where: { id },
        data: { communityNote: body.communityNote },
      });
      if (post.authorId !== userId) {
        await db.notification.create({
          data: {
            type: "MOD_ACTION",
            userId: post.authorId,
            actorId: userId,
            postId: post.id,
            message: `Admin added a Community Note on "${post.title.slice(0, 60)}"`,
          }
        });
      }
      invalidateCache("posts:");
      return post;
    } catch {
      set.status = 500; return { error: "Failed to add note" };
    }
  }, {
    body: t.Object({
      communityNote: t.String()
    })
  });
