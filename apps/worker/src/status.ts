import { config } from "dotenv";
import { resolve } from "node:path";
import Redis from "ioredis";

config({ path: resolve(__dirname, "../../../.env") });

async function showWorkerStatus(): Promise<void> {
  const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", { maxRetriesPerRequest: null });
  try {
    const value = await redis.get("fieldnotes:worker:last-seen");
    if (!value) {
      console.log("Worker last seen: never");
      return;
    }

    const lastSeen = Number(value);
    if (!Number.isSafeInteger(lastSeen)) throw new Error("Worker heartbeat value is invalid");
    const elapsedMs = Math.max(0, Date.now() - lastSeen);
    const elapsedSeconds = Math.floor(elapsedMs / 1_000);
    const age = elapsedSeconds < 60
      ? `${elapsedSeconds}s`
      : elapsedSeconds < 3_600
        ? `${Math.floor(elapsedSeconds / 60)}m ${elapsedSeconds % 60}s`
        : `${Math.floor(elapsedSeconds / 3_600)}h ${Math.floor((elapsedSeconds % 3_600) / 60)}m`;
    const intervalMs = Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS || 30_000);
    const state = elapsedMs > intervalMs * 3 ? "stale" : "recent";
    console.log(`Worker last seen ${age} ago (${state}; ${new Date(lastSeen).toISOString()})`);
  } finally {
    await redis.quit();
  }
}

void showWorkerStatus().catch((error: unknown) => {
  console.error("Could not read worker status:", error);
  process.exitCode = 1;
});
