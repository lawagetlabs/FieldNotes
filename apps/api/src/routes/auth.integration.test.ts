import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import express, { type Request, type RequestHandler } from "express";
import pinoHttp from "pino-http";
import test from "node:test";
import { createDatabase } from "../config/database";
import type { AuthRateLimitDimension } from "../config/auth-rate-limit";
import { createAuthenticate } from "../middleware/authenticate";
import { createAuthRoutes } from "./auth.routes";
import { createAuthToken, hashAuthToken } from "../services/auth-tokens";

const testDatabaseUrl = process.env.AUTH_TEST_DATABASE_URL;

test("password registration, verification, reset, session invalidation, and rate limits", {
  skip: !testDatabaseUrl
}, async () => {
  const database = createDatabase(testDatabaseUrl!);
  const sentTokens = { verification: [] as string[], reset: [] as string[] };
  const rateCounts = new Map<string, number>();

  const testRateLimit = (
    name: string,
    limit: number,
    _windowSeconds: number,
    dimensions: AuthRateLimitDimension[] = ["ip"]
  ): RequestHandler => (request, response, next) => {
    for (const dimension of dimensions) {
      const value = dimension === "ip"
        ? request.ip || "unknown"
        : typeof request.body?.email === "string" ? request.body.email.toLowerCase() : "";
      if (!value) continue;
      const key = `${name}:${dimension}:${value}`;
      const count = (rateCounts.get(key) ?? 0) + 1;
      rateCounts.set(key, count);
      if (count > limit) {
        response.status(429).json({ error: "Too many requests. Please try again later." });
        return;
      }
    }
    next();
  };
  const testConsumeLimit = async (name: string, dimension: AuthRateLimitDimension, value: string, limit: number) => {
    const key = `${name}:${dimension}:${value}`;
    const count = (rateCounts.get(key) ?? 0) + 1;
    rateCounts.set(key, count);
    if (count > limit) throw new Error("Test rate limit exceeded");
  };
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(pinoHttp({ level: "silent" }));
  app.use("/api/v1/auth", createAuthRoutes({
    database,
    rateLimit: testRateLimit,
    consumeRateLimit: testConsumeLimit,
    authenticate: createAuthenticate(database),
    sendVerificationEmail: async (_email, _name, token) => { sentTokens.verification.push(token); },
    sendPasswordResetEmail: async (_email, _name, token) => { sentTokens.reset.push(token); }
  }));

  const server = app.listen(0);
  let email = "";
  let userId = "";
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const origin = `http://127.0.0.1:${address.port}/api/v1/auth`;
    email = `auth-test-${randomUUID()}@example.invalid`;
    const request = (path: string, method: string, body?: object, cookie?: string) => fetch(`${origin}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const credentials = { email, name: "Auth Test Reporter", username: `auth_${randomUUID().replace(/-/g, "").slice(0, 20)}`, password: "Initial-password-123" };

    const registration = await request("/register", "POST", credentials);
    assert.equal(registration.status, 202);
    assert.equal(sentTokens.verification.length, 1);
    assert.equal((await request("/login", "POST", { email, password: credentials.password })).status, 403);

    const verify = await request(`/verify-email?token=${encodeURIComponent(sentTokens.verification[0])}`, "GET");
    assert.equal(verify.status, 200);
    assert.equal((await request(`/verify-email?token=${encodeURIComponent(sentTokens.verification[0])}`, "GET")).status, 400);

    const login = await request("/login", "POST", { email, password: credentials.password });
    assert.equal(login.status, 200);
    const oldSession = login.headers.get("set-cookie")?.split(";")[0];
    assert.ok(oldSession);
    assert.equal((await request("/me", "GET", undefined, oldSession)).status, 200);
    userId = (await database.user.findUniqueOrThrow({ where: { email } })).id;
    const listedSessions = await request("/sessions", "GET", undefined, oldSession);
    assert.equal(listedSessions.status, 200);
    assert.equal((await listedSessions.json() as { sessions: { current: boolean }[] }).sessions[0].current, true);

    const profile = await request("/me", "PATCH", { name: "Updated Reporter", bio: "Reporting on public records." }, oldSession);
    assert.equal(profile.status, 200);
    assert.deepEqual((await profile.json() as { user: { name: string; bio: string } }).user, {
      id: userId,
      email,
      name: "Updated Reporter",
      username: credentials.username,
      avatarUrl: null,
      bio: "Reporting on public records.",
      linkedAccounts: { google: false, password: true }
    });

    const missingAccountReset = await request("/request-password-reset", "POST", { email: `missing-${randomUUID()}@example.invalid` });
    const existingAccountReset = await request("/request-password-reset", "POST", { email });
    assert.equal(missingAccountReset.status, 200);
    assert.equal(existingAccountReset.status, 200);
    assert.deepEqual(await missingAccountReset.json(), await existingAccountReset.json());
    assert.equal(sentTokens.reset.length, 1);

    const newPassword = "Replacement-password-456";
    const reset = await request("/reset-password", "POST", { token: sentTokens.reset[0], password: newPassword });
    assert.equal(reset.status, 200);
    assert.equal((await request("/reset-password", "POST", { token: sentTokens.reset[0], password: "Reused-token-password-789" })).status, 400);
    assert.equal((await request("/me", "GET", undefined, oldSession)).status, 401);
    assert.equal((await request("/login", "POST", { email, password: credentials.password })).status, 401);
    const replacementLogin = await request("/login", "POST", { email, password: newPassword });
    assert.equal(replacementLogin.status, 200);
    const replacementSession = replacementLogin.headers.get("set-cookie")?.split(";")[0];
    assert.ok(replacementSession);
    const sessionsAfterReset = await request("/sessions", "GET", undefined, replacementSession);
    assert.equal((await sessionsAfterReset.json() as { sessions: { current: boolean }[] }).sessions.length, 1);

    const logout = await request("/logout", "POST", undefined, replacementSession);
    assert.equal(logout.status, 204);
    assert.equal((await request("/me", "GET", undefined, replacementSession)).status, 401);

    const secondLogin = await request("/login", "POST", { email, password: newPassword });
    const secondSession = secondLogin.headers.get("set-cookie")?.split(";")[0];
    assert.ok(secondSession);
    assert.equal((await request("/logout-all", "POST", undefined, secondSession)).status, 204);
    assert.equal((await request("/me", "GET", undefined, secondSession)).status, 401);

    const deletionLogin = await request("/login", "POST", { email, password: newPassword });
    const deletionSession = deletionLogin.headers.get("set-cookie")?.split(";")[0];
    assert.ok(deletionSession);

    const expiredVerification = createAuthToken(new Date(Date.now() - 60 * 60 * 1000));
    await database.verificationToken.create({
      data: { userId: (await database.user.findUniqueOrThrow({ where: { email } })).id, tokenHash: expiredVerification.tokenHash, expiresAt: expiredVerification.expiresAt }
    });
    assert.equal((await request(`/verify-email?token=${encodeURIComponent(expiredVerification.token)}`, "GET")).status, 400);

    const expiredReset = createAuthToken(new Date(Date.now() - 60 * 60 * 1000));
    await database.passwordResetToken.create({
      data: { userId: (await database.user.findUniqueOrThrow({ where: { email } })).id, tokenHash: expiredReset.tokenHash, expiresAt: expiredReset.expiresAt }
    });
    assert.equal((await request("/reset-password", "POST", { token: expiredReset.token, password: "Expired-token-password-000" })).status, 400);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await request("/resend-verification", "POST", { email })).status, 200);
    }
    assert.equal((await request("/resend-verification", "POST", { email })).status, 429);

    const storedToken = await database.passwordResetToken.findUnique({ where: { tokenHash: hashAuthToken(sentTokens.reset[0]) } });
    assert.ok(storedToken?.usedAt);
    const deletion = await request("/account", "DELETE", undefined, deletionSession);
    assert.equal(deletion.status, 204);
    const deletedUser = await database.user.findUniqueOrThrow({ where: { id: userId } });
    assert.equal(deletedUser.name, "Former FIELDNOTES contributor");
    assert.equal(deletedUser.bio, "");
    assert.equal(deletedUser.passwordHash, null);
    assert.ok(deletedUser.deletedAt);
  } finally {
    if (userId) await database.user.deleteMany({ where: { id: userId } });
    else if (email) await database.user.deleteMany({ where: { email } });
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await database.$disconnect();
  }
});
