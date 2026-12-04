import { Elysia, t } from "elysia";
import { timingSafeEqual } from "crypto";
import { triggerBotCycle, type BotCycleMode } from "../bots/bot-scheduler";

function matchesCronSecret(provided: string | null | undefined, expected: string | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export const botRoutes = new Elysia({ prefix: "/bots" }).post(
  "/tick",
  async ({ headers, query, body, userId, userRole, set }: any) => {
    const cronSecret = process.env.BOT_CRON_SECRET?.trim();
    const headerSecret =
      headers["x-bot-secret"] ||
      (headers["authorization"]?.startsWith("Bearer ")
        ? headers["authorization"].slice(7).trim()
        : undefined) ||
      (query?.secret as string | undefined);

    const isCronAuthorized = matchesCronSecret(headerSecret, cronSecret);
    const isAdmin = Boolean(userId && userRole === "ADMIN");

    if (!isCronAuthorized && !isAdmin) {
      set.status = 401;
      return { error: "Unauthorized: valid BOT_CRON_SECRET or ADMIN session required" };
    }

    const mode: BotCycleMode =
      body?.mode === "post" || body?.mode === "engage" || body?.mode === "all"
        ? body.mode
        : "auto";
    const force = Boolean(body?.force);

    return triggerBotCycle(mode, force);
  },
  {
    body: t.Optional(
      t.Object({
        mode: t.Optional(t.Union([t.Literal("auto"), t.Literal("post"), t.Literal("engage"), t.Literal("all")])),
        force: t.Optional(t.Boolean()),
      })
    ),
  }
);
