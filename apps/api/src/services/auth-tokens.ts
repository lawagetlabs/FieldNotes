import { createHash, randomBytes } from "node:crypto";

export const AUTH_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

export function createAuthToken(now = new Date()): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashAuthToken(token),
    expiresAt: new Date(now.getTime() + AUTH_TOKEN_LIFETIME_MS)
  };
}

export function hashAuthToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
