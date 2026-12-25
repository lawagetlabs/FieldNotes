import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import Redis from "ioredis";
import { env } from "./env";
import { HttpError } from "../middleware/errors";

const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  connectTimeout: 15_000,
  enableReadyCheck: false,
  maxRetriesPerRequest: 3,
  retryStrategy: (attempt) => Math.min(attempt * 500, 5_000)
});

const incrementWithExpiry = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return count
`;

export type AuthRateLimitDimension = "ip" | "email";

function getDimensionValue(request: Request, dimension: AuthRateLimitDimension): string | undefined {
  if (dimension === "ip") return request.ip || request.socket.remoteAddress || "unknown";
  const email = request.body && typeof request.body.email === "string" ? request.body.email.trim().toLowerCase() : "";
  return email || undefined;
}

export async function consumeAuthRateLimit(
  name: string,
  dimension: AuthRateLimitDimension,
  value: string,
  limit: number,
  windowSeconds: number
): Promise<void> {
  const digest = createHash("sha256").update(value).digest("hex");
  let count: number;
  try {
    count = Number(await redis.eval(
      incrementWithExpiry,
      1,
      `fieldnotes:auth:rate:${name}:${dimension}:${digest}`,
      String(windowSeconds)
    ));
  } catch {
    throw new HttpError(503, "Authentication is temporarily unavailable");
  }
  if (count > limit) throw new HttpError(429, "Too many requests. Please try again later.");
}

export function authRateLimit(
  name: string,
  limit: number,
  windowSeconds: number,
  dimensions: AuthRateLimitDimension[] = ["ip"]
) {
  return (request: Request, response: Response, next: NextFunction): void => {
    void (async () => {
      for (const dimension of dimensions) {
        const value = getDimensionValue(request, dimension);
        if (value) await consumeAuthRateLimit(name, dimension, value, limit, windowSeconds);
      }
    })().then(() => next(), next);
  };
}
