import { Elysia, t } from "elysia";
import { db } from "../db";

const ACCOUNT_SELECT = {
  id: true,
  username: true,
  email: true,
  bio: true,
  avatarColor: true,
  avatarUrl: true,
  bannerUrl: true,
  role: true,
  karma: true,
  defaultFeedSort: true,
  notifyComments: true,
  notifyUpvotes: true,
  notifyPosts: true,
  showOnlineStats: true,
  createdAt: true,
};

export const authRoutes = new Elysia({ prefix: "/auth" })
  .post("/register", async ({ body, set, jwt }) => {
    const existing = await db.user.findFirst({
      where: { OR: [{ username: body.username }, { email: body.email }] }
    });
    if (existing) {
      set.status = 400;
      return { error: "Account with that username or email already exists" };
    }
    try {
      const hashedPassword = await Bun.password.hash(body.password);
      const user = await db.user.create({
        data: {
          username: body.username,
          email: body.email,
          password: hashedPassword,
        },
        select: ACCOUNT_SELECT,
      });
      const token = await jwt.sign({ id: user.id, role: user.role });
      return { user, token, message: "Account created successfully" };
    } catch (e) {
      console.error(e);
      set.status = 500;
      return { error: "Failed to create account" };
    }
  }, {
    body: t.Object({
      username: t.String({ minLength: 3, maxLength: 20 }),
      email: t.String({ format: "email" }),
      password: t.String({ minLength: 6 }),
    })
  })

  .post("/login", async ({ body, set, jwt }) => {
    const user = await db.user.findFirst({
      where: { OR: [{ username: body.identifier }, { email: body.identifier }] },
      include: {
        subscriptions: true,
        favoriteCommunities: { select: { subredditId: true } },
      }
    });
    if (!user) {
      set.status = 401;
      return { error: "Invalid credentials" };
    }
    const valid = await Bun.password.verify(body.password, user.password);
    if (!valid) {
      set.status = 401;
      return { error: "Invalid credentials" };
    }
    const token = await jwt.sign({ id: user.id, role: user.role });
    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        bio: user.bio,
        avatarColor: user.avatarColor,
        avatarUrl: user.avatarUrl,
        bannerUrl: user.bannerUrl,
        role: user.role,
        karma: user.karma,
        defaultFeedSort: user.defaultFeedSort,
        notifyComments: user.notifyComments,
        notifyUpvotes: user.notifyUpvotes,
        notifyPosts: user.notifyPosts,
        showOnlineStats: user.showOnlineStats,
        createdAt: user.createdAt,
        subscriptions: user.subscriptions,
        favoriteCommunities: user.favoriteCommunities,
      },
      message: "Login successful"
    };
  }, {
    body: t.Object({
      identifier: t.String({ minLength: 1 }),
      password: t.String({ minLength: 1 }),
    })
  })

  .get("/account", async ({ userId, set }: any) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        ...ACCOUNT_SELECT,
        _count: { select: { posts: true, comments: true, bookmarks: true, subscriptions: true } },
      },
    });
    if (!user) { set.status = 404; return { error: "User not found" }; }
    return user;
  })

  .patch(
    "/account",
    async ({ body, userId, set }: any) => {
      if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
      const current = await db.user.findUnique({ where: { id: userId } });
      if (!current) { set.status = 404; return { error: "User not found" }; }

      const nextUsername = body.username?.trim();
      if (nextUsername && nextUsername.toLowerCase() !== current.username.toLowerCase()) {
        const dupUser = await db.user.findFirst({
          where: { username: { equals: nextUsername, mode: "insensitive" }, id: { not: userId } },
        });
        if (dupUser) { set.status = 400; return { error: "Username is already taken" }; }
      }

      const nextEmail = body.email?.trim().toLowerCase();
      if (nextEmail && nextEmail.toLowerCase() !== current.email.toLowerCase()) {
        const dupEmail = await db.user.findFirst({
          where: { email: { equals: nextEmail, mode: "insensitive" }, id: { not: userId } },
        });
        if (dupEmail) { set.status = 400; return { error: "Email is already registered" }; }
      }

      const updated = await db.user.update({
        where: { id: userId },
        data: {
          username: nextUsername ?? undefined,
          email: nextEmail ?? undefined,
          bio: body.bio !== undefined ? body.bio : undefined,
          avatarColor: body.avatarColor ?? undefined,
          avatarUrl: body.avatarUrl !== undefined ? body.avatarUrl : undefined,
          bannerUrl: body.bannerUrl !== undefined ? body.bannerUrl : undefined,
          defaultFeedSort: body.defaultFeedSort ?? undefined,
          notifyComments: body.notifyComments !== undefined ? body.notifyComments : undefined,
          notifyUpvotes: body.notifyUpvotes !== undefined ? body.notifyUpvotes : undefined,
          notifyPosts: body.notifyPosts !== undefined ? body.notifyPosts : undefined,
          showOnlineStats: body.showOnlineStats !== undefined ? body.showOnlineStats : undefined,
        },
        select: {
          ...ACCOUNT_SELECT,
          _count: { select: { posts: true, comments: true, bookmarks: true, subscriptions: true } },
        },
      });
      return updated;
    },
    {
      body: t.Object({
        username: t.Optional(t.String({ minLength: 3, maxLength: 20 })),
        email: t.Optional(t.String({ format: "email" })),
        bio: t.Optional(t.String({ maxLength: 1000 })),
        avatarColor: t.Optional(t.String()),
        avatarUrl: t.Optional(t.String()),
        bannerUrl: t.Optional(t.String()),
        defaultFeedSort: t.Optional(t.Union([t.Literal("hot"), t.Literal("new"), t.Literal("top")])),
        notifyComments: t.Optional(t.Boolean()),
        notifyUpvotes: t.Optional(t.Boolean()),
        notifyPosts: t.Optional(t.Boolean()),
        showOnlineStats: t.Optional(t.Boolean()),
      }),
    }
  )

  .patch(
    "/account/password",
    async ({ body, userId, set }: any) => {
      if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
      const user = await db.user.findUnique({ where: { id: userId } });
      if (!user) { set.status = 404; return { error: "User not found" }; }

      const ok = await Bun.password.verify(body.currentPassword, user.password);
      if (!ok) {
        set.status = 400;
        return { error: "Current password is incorrect" };
      }

      const hashedPassword = await Bun.password.hash(body.newPassword);
      await db.user.update({ where: { id: userId }, data: { password: hashedPassword } });
      return { message: "Password updated successfully" };
    },
    {
      body: t.Object({
        currentPassword: t.String({ minLength: 1 }),
        newPassword: t.String({ minLength: 6, maxLength: 100 }),
      }),
    }
  )

  .delete(
    "/account",
    async ({ body, userId, set }: any) => {
      if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
      const user = await db.user.findUnique({ where: { id: userId } });
      if (!user) { set.status = 404; return { error: "User not found" }; }

      const ok = await Bun.password.verify(body.password, user.password);
      if (!ok) {
        set.status = 400;
        return { error: "Password verification failed" };
      }

      await db.$transaction(async (tx) => {
        await tx.report.deleteMany({ where: { reporterId: userId } });
        await tx.subreddit.updateMany({ where: { creatorId: userId }, data: { creatorId: null } });
        await tx.user.delete({ where: { id: userId } });
      });
      return { message: "Account permanently deleted" };
    },
    {
      body: t.Object({
        password: t.String({ minLength: 1 }),
      }),
    }
  )

  .get("/me/:username", async ({ params: { username }, set }) => {
    const user = await db.user.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
      select: {
        id: true, username: true, email: true, bio: true, avatarColor: true, avatarUrl: true, bannerUrl: true, role: true,
        karma: true, createdAt: true, subscriptions: true,
        posts: {
          include: {
            subreddit: true,
            _count: { select: { comments: true, votes: true } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } }
          },
          orderBy: { createdAt: "desc" }, take: 10
        },
        comments: {
          include: { post: { include: { subreddit: true } } },
          orderBy: { createdAt: "desc" }, take: 10
        },
        _count: { select: { posts: true, comments: true } }
      }
    });
    if (!user) { set.status = 404; return { error: "User not found" }; }
    return user;
  })

  .patch("/me/:username", async ({ params: { username }, body, userId, set }) => {
    if (!userId) { set.status = 401; return { error: "Unauthorized" }; }
    const target = await db.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
    if (!target) { set.status = 404; return { error: "User not found" }; }
    if (target.id !== userId) {
      set.status = 403; return { error: "Forbidden" };
    }
    try {
      if (body.newUsername && body.newUsername !== username) {
        const existing = await db.user.findFirst({ where: { username: { equals: body.newUsername, mode: "insensitive" } } });
        if (existing) { set.status = 400; return { error: "Username already taken" }; }
      }

      const user = await db.user.update({
        where: { id: target.id },
        data: {
          username: body.newUsername ?? undefined,
          bio: body.bio ?? undefined,
          avatarColor: body.avatarColor ?? undefined,
          avatarUrl: body.avatarUrl ?? undefined,
          bannerUrl: body.bannerUrl ?? undefined,
        },
        select: { id: true, username: true, email: true, bio: true, avatarColor: true, avatarUrl: true, bannerUrl: true, role: true, karma: true, createdAt: true }
      });
      return user;
    } catch (e) {
      set.status = 400;
      return { error: "Update failed" };
    }
  }, {
    body: t.Object({
      newUsername: t.Optional(t.String({ minLength: 3, maxLength: 20 })),
      bio: t.Optional(t.String({ maxLength: 1000 })),
      avatarColor: t.Optional(t.String()),
      avatarUrl: t.Optional(t.String()),
      bannerUrl: t.Optional(t.String()),
    })
  });
