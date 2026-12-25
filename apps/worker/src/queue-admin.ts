import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { Queue } from "bullmq";

config({ path: resolve(__dirname, "../../../.env") });

async function run(): Promise<void> {
  const [command, jobId] = process.argv.slice(2);
  const queue = new Queue("fieldnotes-notifications", {
    connection: {
      url: process.env.REDIS_URL || "redis://localhost:6379",
      maxRetriesPerRequest: null
    }
  });

  try {
    if (command === "enqueue-test") {
      const id = randomUUID();
      await queue.add("worker-connectivity-test", { testId: id }, { jobId: id });
      console.log(`Queued test job ${id}`);
      return;
    }

    if (command === "waiting") {
      const jobs = await queue.getWaiting(0, 99);
      if (jobs.length === 0) {
        console.log("No waiting jobs.");
        return;
      }
      for (const job of jobs) {
        console.log(JSON.stringify({ id: job.id, name: job.name, timestamp: job.timestamp }));
      }
      return;
    }

    if (command === "failed") {
      const jobs = await queue.getFailed(0, 99);
      if (jobs.length === 0) {
        console.log("No failed jobs.");
        return;
      }
      for (const job of jobs) {
        console.log(JSON.stringify({
          id: job.id,
          name: job.name,
          attemptsMade: job.attemptsMade,
          failedReason: job.failedReason,
          timestamp: job.timestamp
        }));
      }
      return;
    }

    if (command === "retry" && jobId) {
      const job = await queue.getJob(jobId);
      if (!job) throw new Error(`Job ${jobId} was not found`);
      if (!(await job.isFailed())) throw new Error(`Job ${jobId} is not in the failed state`);
      await job.retry("failed");
      console.log(`Requeued failed job ${jobId}`);
      return;
    }

    throw new Error("Usage: queue:test | queue:waiting | queue:failed | queue:retry -- <jobId>");
  } finally {
    await queue.close();
  }
}

void run().catch((error: unknown) => {
  console.error("Queue administration failed:", error);
  process.exitCode = 1;
});
