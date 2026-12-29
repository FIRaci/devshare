import { Router } from "express";
import { z } from "zod";
import { db, invalidateCache } from "../db";
import { invalidateBm25Index } from "../utils/bm25-search";
import { isPrismaNotFound, isPrismaUniqueError, transferSubredditOwnership } from "../utils/community-ownership";
import { signJwt } from "../utils/jwt";
import { hashPassword, verifyPassword } from "../utils/password";
import { asyncHandler, validateBody } from "../utils/validate";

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

const registerSchema = z.object({
  username: z.string().min(3).max(20),
  email: z.string().email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

const updateAccountSchema = z.object({
  username: z.string().min(3).max(20).optional(),
  email: z.string().email().optional(),
  bio: z.string().max(1000).optional(),
  avatarColor: z.string().optional(),
  avatarUrl: z.string().optional(),
  bannerUrl: z.string().optional(),
  defaultFeedSort: z.enum(["hot", "new", "top"]).optional(),
  notifyComments: z.boolean().optional(),
  notifyUpvotes: z.boolean().optional(),
  notifyPosts: z.boolean().optional(),
  showOnlineStats: z.boolean().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  newUsername: z.string().min(3).max(20).optional(),
  bio: z.string().max(1000).optional(),
  avatarColor: z.string().optional(),
  avatarUrl: z.string().optional(),
  bannerUrl: z.string().optional(),
});

export const authRoutes = Router();

authRoutes.post(
  "/register",
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const username = req.body.username.trim();
    const email = req.body.email.trim().toLowerCase();
    const password = req.body.password;
    const existing = await db.user.findFirst({
      where: {
        OR: [
          { username: { equals: username, mode: "insensitive" } },
          { email: { equals: email, mode: "insensitive" } },
        ],
      },
    });
    if (existing) {
      return res.status(409).json({ error: "Account with that username or email already exists" });
    }
    try {
      const hashedPassword = await hashPassword(password);
      const user = await db.user.create({
        data: { username, email, password: hashedPassword },
        select: ACCOUNT_SELECT,
      });
      const token = signJwt({ id: user.id, role: user.role });
      return res.json({ user, token, message: "Account created successfully" });
    } catch (e) {
      if (isPrismaUniqueError(e)) {
        return res.status(409).json({ error: "Account with that username or email already exists" });
      }
      console.error(e);
      return res.status(500).json({ error: "Failed to create account" });
    }
  })
);

authRoutes.post(
  "/login",
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const identifier = req.body.identifier.trim();
    const password = req.body.password;
    const user = await db.user.findFirst({
      where: {
        OR: [
          { username: { equals: identifier, mode: "insensitive" } },
          { email: { equals: identifier, mode: "insensitive" } },
        ],
      },
      include: {
        subscriptions: true,
        favoriteCommunities: { select: { subredditId: true } },
      },
    });
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const token = signJwt({ id: user.id, role: user.role });
    return res.json({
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
      message: "Login successful",
    });
  })
);

authRoutes.get(
  "/me",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const user = await db.user.findUnique({
      where: { id: userId },
      include: {
        subscriptions: true,
        favoriteCommunities: { select: { subredditId: true } },
      },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    // Same shape as /login so the client can resync a stale localStorage snapshot
    return res.json({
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
    });
  })
);

authRoutes.get(
  "/account",
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        ...ACCOUNT_SELECT,
        _count: { select: { posts: true, comments: true, bookmarks: true, subscriptions: true } },
      },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json(user);
  })
);

authRoutes.patch(
  "/account",
  validateBody(updateAccountSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const current = await db.user.findUnique({ where: { id: userId } });
    if (!current) return res.status(404).json({ error: "User not found" });

    const body = req.body;
    const nextUsername = body.username?.trim();
    if (nextUsername && nextUsername.toLowerCase() !== current.username.toLowerCase()) {
      const dupUser = await db.user.findFirst({
        where: { username: { equals: nextUsername, mode: "insensitive" }, id: { not: userId } },
      });
      if (dupUser) return res.status(400).json({ error: "Username is already taken" });
    }

    const nextEmail = body.email?.trim().toLowerCase();
    if (nextEmail && nextEmail.toLowerCase() !== current.email.toLowerCase()) {
      const dupEmail = await db.user.findFirst({
        where: { email: { equals: nextEmail, mode: "insensitive" }, id: { not: userId } },
      });
      if (dupEmail) return res.status(400).json({ error: "Email is already registered" });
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
    return res.json(updated);
  })
);

authRoutes.patch(
  "/account/password",
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found" });

    const ok = await verifyPassword(req.body.currentPassword, user.password);
    if (!ok) return res.status(400).json({ error: "Current password is incorrect" });

    const hashedPassword = await hashPassword(req.body.newPassword);
    await db.user.update({ where: { id: userId }, data: { password: hashedPassword } });
    return res.json({ message: "Password updated successfully" });
  })
);

authRoutes.delete(
  "/account",
  validateBody(deleteAccountSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.role === "ADMIN") {
      const adminCount = await db.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        return res.status(400).json({ error: "Cannot delete the last remaining administrator account" });
      }
    }

    const ok = await verifyPassword(req.body.password, user.password);
    if (!ok) return res.status(400).json({ error: "Password verification failed" });

    try {
      await db.$transaction(async (tx) => {
        const ownedSubs = await tx.subreddit.findMany({
          where: { creatorId: userId },
          select: { id: true },
        });
        for (const sub of ownedSubs) {
          await transferSubredditOwnership(tx, sub.id, userId, "CREATOR_DELETED");
        }
        await tx.report.deleteMany({ where: { reporterId: userId } });
        await tx.user.delete({ where: { id: userId } });
      });
    } catch (err) {
      if (isPrismaNotFound(err)) {
        return res.status(404).json({ error: "Account was already deleted" });
      }
      throw err;
    }
    invalidateCache("subs:");
    invalidateCache("posts:");
    invalidateBm25Index();
    return res.json({ message: "Account permanently deleted" });
  })
);

authRoutes.get(
  "/me/:username",
  asyncHandler(async (req, res) => {
    const viewerId = req.userId;
    const viewerRole = req.userRole;
    const baseUser = await db.user.findFirst({
      where: { username: { equals: req.params.username, mode: "insensitive" } },
      select: { id: true },
    });
    if (!baseUser) return res.status(404).json({ error: "User not found" });

    const isSelfOrAdmin = Boolean(viewerId && (viewerId === baseUser.id || viewerRole === "ADMIN"));
    const subVisibility =
      viewerRole === "ADMIN"
        ? {}
        : viewerId
          ? {
              OR: [
                { isPrivate: false },
                { creatorId: viewerId },
                { moderators: { some: { id: viewerId } } },
                { subscribers: { some: { userId: viewerId } } },
              ],
            }
          : { isPrivate: false };

    const postWhere: any = {
      ...(isSelfOrAdmin ? {} : { status: "APPROVED" }),
      subreddit: subVisibility,
    };

    const user = await db.user.findUnique({
      where: { id: baseUser.id },
      select: {
        id: true,
        username: true,
        email: isSelfOrAdmin,
        bio: true,
        avatarColor: true,
        avatarUrl: true,
        bannerUrl: true,
        role: true,
        karma: true,
        createdAt: true,
        subscriptions: true,
        posts: {
          where: postWhere,
          include: {
            subreddit: true,
            _count: { select: { comments: true, votes: true } },
            votes: { select: { type: true, userId: true } },
            bookmarks: { select: { userId: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        comments: {
          where: {
            post: {
              ...(viewerRole === "ADMIN" ? {} : { status: "APPROVED" }),
              subreddit: subVisibility,
            },
          },
          include: { post: { include: { subreddit: true } } },
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        _count: { select: { posts: true, comments: true } },
      },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json(user);
  })
);

authRoutes.patch(
  "/me/:username",
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    const username = req.params.username;
    const target = await db.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
    if (!target) return res.status(404).json({ error: "User not found" });
    if (target.id !== userId) return res.status(403).json({ error: "Forbidden" });

    try {
      const body = req.body;
      if (body.newUsername && body.newUsername !== username) {
        const existing = await db.user.findFirst({
          where: { username: { equals: body.newUsername, mode: "insensitive" } },
        });
        if (existing) return res.status(400).json({ error: "Username already taken" });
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
        select: {
          id: true,
          username: true,
          email: true,
          bio: true,
          avatarColor: true,
          avatarUrl: true,
          bannerUrl: true,
          role: true,
          karma: true,
          createdAt: true,
        },
      });
      return res.json(user);
    } catch {
      return res.status(400).json({ error: "Update failed" });
    }
  })
);
