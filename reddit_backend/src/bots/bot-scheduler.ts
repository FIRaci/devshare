import { db } from "../db";
import { ensureBotSchedulerConfig } from "./bot-personas";
import { runDailyPostCycle, type PostBotRunResult } from "./bot-post-runner";
import { runEngageCycle, type EngageBotRunResult } from "./bot-engage-runner";

export type BotCycleMode = "auto" | "post" | "engage" | "all";

export interface BotTickReport {
  skippedReason?: string;
  postResult?: PostBotRunResult;
  engageResult?: EngageBotRunResult;
  checkedAt: string;
}

let inProcessRunning = false;
let schedulerInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Executes due (or forced) bot post/engagement cycles using a DB lock
 * so wake-ups, timers, and cron webhooks cannot overlap.
 */
export async function triggerBotCycle(
  mode: BotCycleMode = "auto",
  force = false
): Promise<BotTickReport> {
  const checkedAt = new Date().toISOString();
  if (inProcessRunning) {
    return { skippedReason: "already_running_in_process", checkedAt };
  }

  inProcessRunning = true;
  let lockAcquired = false;

  try {
    const config = await ensureBotSchedulerConfig();

    if (!force && !config.enabled) {
      return { skippedReason: "scheduler_disabled", checkedAt };
    }

    const now = new Date();
    const postDue =
      mode === "post" ||
      mode === "all" ||
      (mode === "auto" &&
        (force ||
          !config.lastPostRunAt ||
          now.getTime() - config.lastPostRunAt.getTime() >=
            config.postIntervalHours * 3_600_000));

    const engageDue =
      mode === "engage" ||
      mode === "all" ||
      (mode === "auto" &&
        (force ||
          !config.lastEngageRunAt ||
          now.getTime() - config.lastEngageRunAt.getTime() >=
            config.engageIntervalMinutes * 60_000));

    if (!force && !postDue && !engageDue) {
      return { skippedReason: "not_due_yet", checkedAt };
    }

    // Acquire lightweight DB lease for 60s
    const lease = await db.botSchedulerConfig.updateMany({
      where: {
        id: "default",
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
      data: {
        lockedUntil: new Date(now.getTime() + 60_000),
      },
    });

    if (lease.count === 0) {
      return { skippedReason: "locked_by_another_worker", checkedAt };
    }
    lockAcquired = true;

    const report: BotTickReport = { checkedAt };

    if (mode === "post" || mode === "all" || (mode === "auto" && postDue)) {
      report.postResult = await runDailyPostCycle(config.maxBotPosts);
    }

    if (mode === "engage" || mode === "all" || (mode === "auto" && engageDue)) {
      report.engageResult = await runEngageCycle();
    }

    return report;
  } catch (err) {
    console.error("[bot-scheduler] Cycle failed:", err);
    return {
      skippedReason: `error: ${(err as Error).message}`,
      checkedAt,
    };
  } finally {
    if (lockAcquired) {
      await db.botSchedulerConfig
        .updateMany({
          where: { id: "default" },
          data: { lockedUntil: null },
        })
        .catch(() => {});
    }
    inProcessRunning = false;
  }
}

/**
 * Starts the periodic bot scheduler with a startup catch-up check (handles Render Free sleep)
 * followed by a 5-minute in-process poll when awake.
 */
export function startBotScheduler(): void {
  if (schedulerInterval) return;

  setTimeout(() => {
    void triggerBotCycle("auto", false).then((res) => {
      if (res.postResult?.executed || res.engageResult?.executed) {
        console.log("[bot-scheduler] Startup catch-up executed:", JSON.stringify(res));
      }
    });
  }, 8_000);

  schedulerInterval = setInterval(() => {
    void triggerBotCycle("auto", false).then((res) => {
      if (res.postResult?.executed || res.engageResult?.executed) {
        console.log("[bot-scheduler] Periodic cycle executed:", JSON.stringify(res));
      }
    });
  }, 5 * 60_000);
}
