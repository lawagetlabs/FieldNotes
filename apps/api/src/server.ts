import { database } from "./config/database";
import { env } from "./config/env";
import { notifications } from "./config/queue";
import { closeStorageConnections } from "./services/storage";
import { app } from "./app";

const server = app.listen(env.API_PORT, () => {
  console.info(`FIELDNOTES API listening on port ${env.API_PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received; shutting down`);
  server.close(async (error) => {
    if (error) {
      console.error("HTTP server shutdown failed", error);
      process.exitCode = 1;
    }
    closeStorageConnections();
    await Promise.all([database.$disconnect(), notifications.close()]);
    process.exit();
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
