import { Elysia, t } from "elysia";
import { db } from "../db";
import { buildFileTree } from "./repo-tree-builder";
import { resolveRepoAccess, sanitizeRepoFilePath } from "./repo-query-helper";
import { createRepoWithInit, commitRepoChange } from "./repo-mutations";

export const repositoryRoutes = new Elysia({ prefix: "/repos" })
  .get("/", async ({ query, userId }) => {
    const { owner, search, mine } = query as { owner?: string; search?: string; mine?: string };
    const where: any = {};

    if (mine === "true" && userId) {
      where.ownerId = userId;
    } else if (owner) {
      const u = await db.user.findFirst({ where: { username: { equals: owner, mode: "insensitive" } } });
      if (!u) return [];
      where.ownerId = u.id;
      if (u.id !== userId) where.isPrivate = false;
    } else if (userId) {
      where.OR = [{ isPrivate: false }, { ownerId: userId }];
    } else {
      where.isPrivate = false;
    }

    if (search) {
      const searchCond = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } }
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }];
        delete where.OR;
      } else {
        where.OR = searchCond;
      }
    }

    return db.repository.findMany({
      where,
      include: {
        owner: { select: { id: true, username: true, avatarUrl: true, avatarColor: true } },
        _count: { select: { commits: true, files: true } }
      },
      orderBy: { updatedAt: "desc" },
      take: 50
    });
  })

  .post("/", async ({ body, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Authentication required" }; }
    const currentUser = await db.user.findUnique({ where: { id: userId }, select: { id: true, username: true } });
    if (!currentUser) { set.status = 401; return { error: "User not found" }; }

    const res = await createRepoWithInit(currentUser.id, currentUser.username, body);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    return res.repo;
  }, {
    body: t.Object({
      name: t.String({ minLength: 1 }),
      description: t.Optional(t.String()),
      isPrivate: t.Optional(t.Boolean()),
      initReadme: t.Optional(t.Boolean())
    })
  })

  .get("/:owner/:repo", async ({ params, userId, set }) => {
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    const { starredBy, ...rest } = res.repo as any;
    return { ...rest, isStarred: Array.isArray(starredBy) && starredBy.length > 0 };
  })

  .delete("/:owner/:repo", async ({ params, userId, userRole, set }) => {
    if (!userId) { set.status = 401; return { error: "Authentication required" }; }
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    if (res.repo.ownerId !== userId && userRole !== "ADMIN") {
      set.status = 403; return { error: "Forbidden" };
    }
    await db.repository.delete({ where: { id: res.repo.id } });
    return { message: "Repository deleted" };
  })

  .post("/:owner/:repo/star", async ({ params, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Authentication required" }; }
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }

    const existing = await db.repoStar.findUnique({
      where: { userId_repoId: { userId, repoId: res.repo.id } }
    });

    if (existing) {
      await db.$transaction([
        db.repoStar.delete({ where: { userId_repoId: { userId, repoId: res.repo.id } } }),
        db.repository.update({ where: { id: res.repo.id }, data: { stars: { decrement: 1 } } })
      ]);
      return { starred: false, stars: Math.max(0, res.repo.stars - 1) };
    }

    await db.$transaction([
      db.repoStar.create({ data: { userId, repoId: res.repo.id } }),
      db.repository.update({ where: { id: res.repo.id }, data: { stars: { increment: 1 } } })
    ]);
    return { starred: true, stars: res.repo.stars + 1 };
  })

  .get("/:owner/:repo/tree", async ({ params, query, userId, set }) => {
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    const files = await db.repoFile.findMany({ where: { repoId: res.repo.id }, include: { lastCommit: true } });
    return buildFileTree(files, (query as { path?: string }).path || "");
  })

  .get("/:owner/:repo/file", async ({ params, query, userId, set }) => {
    const cleanPath = sanitizeRepoFilePath((query as { path?: string }).path || "");
    if (!cleanPath) { set.status = 400; return { error: "Valid file path required" }; }
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    const file = await db.repoFile.findUnique({
      where: { repoId_path: { repoId: res.repo.id, path: cleanPath } },
      include: { lastCommit: true }
    });
    if (!file) { set.status = 404; return { error: "File not found" }; }
    return file;
  })

  .post("/:owner/:repo/commit", async ({ params, body, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Authentication required" }; }
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    if (res.repo.ownerId !== userId) { set.status = 403; return { error: "Only repository owner can commit directly" }; }

    const cleanPath = sanitizeRepoFilePath(body.path);
    if (!cleanPath) { set.status = 400; return { error: "Invalid file path" }; }

    const actor = await db.user.findUnique({ where: { id: userId }, select: { username: true } });
    return commitRepoChange({
      repoId: res.repo.id,
      userId,
      authorName: actor?.username || res.ownerUser.username,
      action: body.action,
      filePath: cleanPath,
      content: body.content,
      message: body.message
    });
  }, {
    body: t.Object({
      action: t.String(),
      path: t.String({ minLength: 1 }),
      content: t.Optional(t.String()),
      message: t.String({ minLength: 1 })
    })
  })

  .get("/:owner/:repo/commits", async ({ params, userId, set }) => {
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    return db.repoCommit.findMany({ where: { repoId: res.repo.id }, orderBy: { createdAt: "desc" }, take: 100 });
  })

  .get("/:owner/:repo/commits/:hash", async ({ params, userId, set }) => {
    const res = await resolveRepoAccess(params.owner, params.repo, userId);
    if ("error" in res) { set.status = res.status; return { error: res.error }; }
    const commit = await db.repoCommit.findFirst({ where: { repoId: res.repo.id, hash: params.hash } });
    if (!commit) { set.status = 404; return { error: "Commit not found" }; }
    return commit;
  });
