import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { postRoutes } from "./routes/posts";
import { subredditRoutes } from "./routes/subreddits";
import { commentRoutes } from "./routes/comments";
import { authRoutes } from "./routes/auth";
import { reportRoutes } from "./routes/reports";
import { notificationRoutes } from "./routes/notifications";
import { uploadRoutes } from "./routes/upload";
import { adminRoutes } from "./routes/admin";
import { botRoutes } from "./routes/bots";
import { aiRoutes } from "./routes/ai";
import { db } from "./db";
import { authMiddleware } from "./auth-guard";
import { rateLimit } from "./rate-limiter";
import { ensureDefaultSeed } from "./bootstrap-seed";
import { ensureFullTextSearch } from "./utils/pg-fulltext-search";
import { isPrismaFkError, isPrismaNotFound, isPrismaUniqueError } from "./utils/community-ownership";
import { startBotScheduler } from "./bots/bot-scheduler";

const app = express();

app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Rate limiter (skip root healthcheck and static uploads)
app.use((req, res, next) => {
  if (req.path === "/" || req.path.startsWith("/uploads/")) return next();
  const forwarded = req.headers["x-forwarded-for"];
  const cfIp = req.headers["cf-connecting-ip"];
  const rawIp =
    (typeof forwarded === "string" ? forwarded : Array.isArray(forwarded) ? forwarded[0] : "") ||
    (typeof cfIp === "string" ? cfIp : "") ||
    req.ip ||
    "127.0.0.1";
  const key = rawIp.split(",")[0].trim() || "global";
  if (!rateLimit(key)) {
    return res.status(429).json({ error: "Too many requests. Please wait a moment." });
  }
  return next();
});

app.use(authMiddleware);
app.use(uploadRoutes);
app.use("/api", uploadRoutes);
app.use(express.static("public"));

app.get("/", (_req, res) => {
  return res.json({ status: "DevShare API is running (Node.js/Express)", version: "3.0", apiDocs: "/api" });
});

// Standard API Group with /api prefix
const apiRouter = express.Router();
apiRouter.use("/auth", authRoutes);
apiRouter.use("/posts", postRoutes);
apiRouter.use("/subreddits", subredditRoutes);
apiRouter.use("/comments", commentRoutes);
apiRouter.use("/reports", reportRoutes);
apiRouter.use("/notifications", notificationRoutes);
apiRouter.use(uploadRoutes);
apiRouter.use("/admin", adminRoutes);
apiRouter.use("/bots", botRoutes);
apiRouter.use("/ai", aiRoutes);

// Dual-mount: standard /api prefix + direct routes for complete client compatibility
app.use("/api", apiRouter);
app.use("/auth", authRoutes);
app.use("/posts", postRoutes);
app.use("/subreddits", subredditRoutes);
app.use("/comments", commentRoutes);
app.use("/reports", reportRoutes);
app.use("/notifications", notificationRoutes);
app.use(uploadRoutes);
app.use("/admin", adminRoutes);
app.use("/bots", botRoutes);
app.use("/ai", aiRoutes);

// Global error fallback so unhandled rejections return clean JSON
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled Express error:", err);
  if (res.headersSent) return;
  if (isPrismaNotFound(err) || isPrismaFkError(err)) {
    res.status(404).json({ error: "Resource no longer exists" });
    return;
  }
  if (isPrismaUniqueError(err)) {
    res.status(409).json({ error: "Conflict: record already exists" });
    return;
  }
  res.status(500).json({ error: "Internal server error" });
});

const port = Number(process.env.PORT) || 3001;
const host = "0.0.0.0";

app.listen(port, host, () => {
  console.log(`DevShare Node API is running at ${host}:${port}`);
});

db.$connect().then(async () => {
  console.log("Database connected");
  void ensureFullTextSearch();
  try {
    await ensureDefaultSeed();
    console.log("Default admin, bot personas, and rich catalog verified");
    startBotScheduler();
  } catch (err) {
    console.error("Bootstrap seed failed:", err);
  }
});
