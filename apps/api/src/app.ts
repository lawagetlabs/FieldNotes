import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { database } from "./config/database";
import { env } from "./config/env";
import { notifications } from "./config/queue";
import { authRateLimit } from "./config/auth-rate-limit";
import { errorHandler, HttpError } from "./middleware/errors";
import { authRoutes } from "./routes/auth.routes";
import { fileRoutes } from "./routes/file.routes";
import { investigationRoutes } from "./routes/investigation.routes";
import { platformRoutes } from "./routes/platform.routes";

const app = express();
const allowedOrigins = new Set([env.WEB_ORIGIN]);
const localOrigin = new URL(env.WEB_ORIGIN);
if (localOrigin.hostname === "localhost" || localOrigin.hostname === "127.0.0.1") {
  const alternateOrigin = new URL(localOrigin);
  alternateOrigin.hostname = localOrigin.hostname === "localhost" ? "127.0.0.1" : "localhost";
  allowedOrigins.add(alternateOrigin.origin);
}
app.disable("x-powered-by");
app.set("trust proxy", env.NODE_ENV === "production" ? 1 : false);
app.use(helmet({
  crossOriginResourcePolicy: { policy: "same-site" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", env.WEB_ORIGIN],
      frameAncestors: ["'none'"]
    }
  }
}));
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]
}));
app.use((request, _response, next) => {
  const origin = request.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    next(new HttpError(403, "Request origin is not allowed"));
    return;
  }
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(pinoHttp({
  level: env.NODE_ENV === "development" ? "info" : "warn",
  redact: {
    paths: ["req.url", "req.headers.cookie", "req.headers.authorization", "res.headers.set-cookie"],
    censor: "[Redacted]"
  }
}));

app.use("/api/v1/auth", authRateLimit("auth-global", 20, 15 * 60), authRoutes);
app.use("/api/v1/files", fileRoutes);
app.use("/api/v1/investigations", investigationRoutes);
app.use("/api/v1", platformRoutes);

app.get(["/health", "/api/health"], async (_request, response) => {
  let databaseHealthy = false;
  let redisHealthy = false;
  try {
    await database.$queryRaw`SELECT 1`;
    databaseHealthy = true;
  } catch (error) {
    console.error("Database health check failed", error);
  }
  let redisHealthTimer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      notifications.getJobCounts(),
      new Promise<never>((_resolve, reject) => {
        redisHealthTimer = setTimeout(() => reject(new Error("Redis health check timed out")), 12_000);
      })
    ]);
    redisHealthy = true;
  } catch (error) {
    console.error("Redis health check failed", error);
  } finally {
    if (redisHealthTimer) clearTimeout(redisHealthTimer);
  }
  const healthy = databaseHealthy && redisHealthy;
  response.status(databaseHealthy ? 200 : 503).json({
    status: healthy ? "healthy" : "degraded",
    services: { database: databaseHealthy, redis: redisHealthy }
  });
});

app.use((_request, _response, next) => next(new HttpError(404, "Route not found")));
app.use(errorHandler);

export default app;
