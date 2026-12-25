import { config } from "dotenv";
import { resolve } from "node:path";
import { Worker } from "bullmq";
import Redis from "ioredis";
import pino from "pino";

config({ path: resolve(__dirname, "../../../.env") });
const logger = pino({ level: process.env.LOG_LEVEL || "info" });
const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const heartbeatIntervalMs = Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS || 30_000);
if (!Number.isSafeInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 1_000) {
  throw new Error("WORKER_HEARTBEAT_INTERVAL_MS must be an integer of at least 1000");
}

const heartbeatKey = "fieldnotes:worker:last-seen";
const heartbeatConnection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const worker = new Worker("fieldnotes-notifications", async (job) => {
  logger.info({ jobId: job.id, type: job.name }, "Notification event received");
}, {
  connection: { url: redisUrl, maxRetriesPerRequest: null },
  concurrency: 5
});

async function writeHeartbeat(): Promise<void> {
  try {
    await heartbeatConnection.set(heartbeatKey, Date.now().toString());
  } catch (error) {
    logger.error({ error }, "Failed to update worker heartbeat");
  }
}

void writeHeartbeat();
const heartbeatTimer = setInterval(() => void writeHeartbeat(), heartbeatIntervalMs);
heartbeatTimer.unref();

worker.on("completed", (job) => logger.info({ jobId: job.id }, "Background job completed"));
worker.on("failed", (job, error) => logger.error({ jobId: job?.id, error }, "Background job failed"));
worker.on("error", (error) => logger.error({ error }, "Notification worker error"));

let stopping = false;
async function stop(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, "Stopping notification worker");
  clearInterval(heartbeatTimer);
  await worker.close();
  await heartbeatConnection.quit();
}

process.on("SIGTERM", () => void stop("SIGTERM").catch((error: unknown) => {
  logger.error({ error }, "Failed to stop notification worker cleanly");
  process.exitCode = 1;
}));
process.on("SIGINT", () => void stop("SIGINT").catch((error: unknown) => {
  logger.error({ error }, "Failed to stop notification worker cleanly");
  process.exitCode = 1;
}));
