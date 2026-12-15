import { seedDatabase } from "./seed";

export async function ensureDatabaseReady(): Promise<void> {
  if (!globalThis.__ompsInitialized) {
    globalThis.__ompsInitialized = seedDatabase().catch((err) => {
      globalThis.__ompsInitialized = undefined;
      throw err;
    });
  }
  await globalThis.__ompsInitialized;
}
