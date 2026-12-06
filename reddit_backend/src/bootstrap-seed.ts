import { db as prisma } from "./db";
import { ensureBotPersonas, ensureBotSchedulerConfig } from "./bots/bot-personas";
import { seedRichCatalog } from "./seeds/seed-rich-catalog";
import { hashPassword } from "./utils/password";

/**
 * Idempotently ensure the default admin account, bot personas, scheduler config,
 * 8 communities, and rich starter catalog exist.
 * Safe to call both on backend startup (e.g. Render deploy) and via `bun run src/seed.ts`.
 */
export async function ensureDefaultSeed() {
  const adminUsername = (process.env.ADMIN_USERNAME || "devshare_admin").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@devshare.dev").trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "password123";

  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ username: adminUsername }, { email: adminEmail }] },
  });
  const hashedPassword = existingUser ? existingUser.password : await hashPassword(adminPassword);

  const adminUser = existingUser
    ? await prisma.user.update({
        where: { id: existingUser.id },
        data: { role: "ADMIN" },
      })
    : await prisma.user.create({
        data: {
          username: adminUsername,
          email: adminEmail,
          password: hashedPassword,
          role: "ADMIN",
        },
      });

  const botUsers = await ensureBotPersonas();
  await ensureBotSchedulerConfig();
  await seedRichCatalog(adminUser.id, botUsers);
}
