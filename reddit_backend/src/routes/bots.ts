import { Router } from "express";
import { timingSafeEqual } from "crypto";
import { z } from "zod";
import { triggerBotCycle, type BotCycleMode } from "../bots/bot-scheduler";
import { asyncHandler, validateBody } from "../utils/validate";

function matchesCronSecret(provided: string | null | undefined, expected: string | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const tickSchema = z
  .object({
    mode: z.enum(["auto", "post", "engage", "all"]).optional(),
    force: z.boolean().optional(),
  })
  .optional();

export const botRoutes = Router();

botRoutes.post(
  "/tick",
  validateBody(tickSchema),
  asyncHandler(async (req, res) => {
    const cronSecret = process.env.BOT_CRON_SECRET?.trim();
    const authHeader = req.headers.authorization;
    const headerSecret =
      (req.headers["x-bot-secret"] as string | undefined) ||
      (typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : undefined) ||
      (typeof req.query?.secret === "string" ? req.query.secret : undefined);

    const isCronAuthorized = matchesCronSecret(headerSecret, cronSecret);
    const isAdmin = Boolean(req.userId && req.userRole === "ADMIN");

    if (!isCronAuthorized && !isAdmin) {
      return res.status(401).json({ error: "Unauthorized: valid BOT_CRON_SECRET or ADMIN session required" });
    }

    const mode: BotCycleMode =
      req.body?.mode === "post" || req.body?.mode === "engage" || req.body?.mode === "all"
        ? req.body.mode
        : "auto";
    const force = Boolean(req.body?.force);

    return res.json(await triggerBotCycle(mode, force));
  })
);
