import { Queue } from "bullmq";
import { env } from "./env";

export const notifications = new Queue("fieldnotes-notifications", {
  connection: {
    url: env.REDIS_URL,
    maxRetriesPerRequest: null,
    connectTimeout: 15_000,
    enableReadyCheck: false,
    retryStrategy: (attempt) => Math.min(attempt * 500, 5_000)
  },
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 5_000 },
    removeOnComplete: { age: 24 * 60 * 60, count: 1_000 },
    removeOnFail: { age: 7 * 24 * 60 * 60, count: 500 }
  }
});
