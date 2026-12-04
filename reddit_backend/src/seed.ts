import { closeDb } from "./db";
import { ensureDefaultSeed } from "./bootstrap-seed";

async function main() {
  await ensureDefaultSeed();
  console.log("DevShare seeding finished successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await closeDb();
  });
