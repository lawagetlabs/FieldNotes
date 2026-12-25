import { randomBytes, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { ArticleStatus } from "../generated/prisma/client";
import { z } from "zod";
import { database } from "../config/database";
import { env } from "../config/env";
import { authRateLimit, consumeAuthRateLimit } from "../config/auth-rate-limit";
import { authenticate, clearOAuthState, clearSession, issueSession, revokeCurrentSession } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { sendPasswordResetEmail, sendVerificationEmail } from "../services/auth-email";
import { createAuthToken, hashAuthToken } from "../services/auth-tokens";
import { resolveGoogleAccount } from "../services/google-identity";
import { deletePrivateFile } from "../services/storage";
import { isPasswordSignupAllowed, isPublicSignupAllowed } from "../services/signup-policy";
import { slugify } from "../services/slug";

export type AuthRouteDependencies = {
  database: typeof database;
  rateLimit: typeof authRateLimit;
  consumeRateLimit: typeof consumeAuthRateLimit;
  authenticate: typeof authenticate;
  sendVerificationEmail: typeof sendVerificationEmail;
  sendPasswordResetEmail: typeof sendPasswordResetEmail;
};

export function createAuthRoutes(overrides: Partial<AuthRouteDependencies> = {}) {
const {
  database: db,
  rateLimit,
  consumeRateLimit,
  authenticate: authenticateMiddleware,
  sendVerificationEmail: sendVerification,
  sendPasswordResetEmail: sendPasswordReset
} = {
  database,
  rateLimit: authRateLimit,
  consumeRateLimit: consumeAuthRateLimit,
  authenticate,
  sendVerificationEmail,
  sendPasswordResetEmail,
  ...overrides
};
const routes = Router();
const registration = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
  name: z.string().trim().min(2).max(100),
  username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  password: z.string().min(12).max(128)
});
const login = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), password: z.string().min(1).max(128) });
const emailInput = z.object({ email: z.string().email().max(254).transform((value) => value.toLowerCase()) });
const resetInput = z.object({ token: z.string().min(32).max(128), password: z.string().min(12).max(128) });
const genericVerificationMessage = "If the address can be verified, a verification email will be sent.";
const genericResetMessage = "If an account exists for that address, password reset instructions will be sent.";

function safeErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return error.code;
  }
  return error instanceof Error ? error.name : "UnknownError";
}

async function createVerificationToken(userId: string): Promise<string> {
  const token = createAuthToken();
  await db.$transaction(async (transaction) => {
    await transaction.verificationToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() }
    });
    await transaction.verificationToken.create({
      data: { userId, tokenHash: token.tokenHash, expiresAt: token.expiresAt }
    });
  });
  return token.token;
}

async function createPasswordResetToken(userId: string): Promise<string> {
  const token = createAuthToken();
  await db.$transaction(async (transaction) => {
    await transaction.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() }
    });
    await transaction.passwordResetToken.create({
      data: { userId, tokenHash: token.tokenHash, expiresAt: token.expiresAt }
    });
  });
  return token.token;
}

routes.post(
  "/register",
  rateLimit("register", 5, 60 * 60, ["ip", "email"]),
  asyncHandler(async (request, response) => {
    if (!isPasswordSignupAllowed(env.NODE_ENV, env.ALLOW_PUBLIC_SIGNUP, env.ALLOW_PASSWORD_SIGNUP)) {
      throw new HttpError(403, "Password registration is disabled");
    }
    const input = registration.parse(request.body);
    const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) {
      response.status(202).json({ message: genericVerificationMessage });
      return;
    }

    const baseUsername = slugify(input.username ?? input.email.split("@")[0]).replace(/-/g, "_").slice(0, 25) || "journalist";
    let username = baseUsername.length >= 3 ? baseUsername : `user_${baseUsername}`;
    for (let suffix = 1; await db.user.findUnique({ where: { username }, select: { id: true } }); suffix += 1) {
      username = `${baseUsername.slice(0, 25 - String(suffix).length)}${suffix}`;
    }

    const user = await db.user.create({
      data: {
        email: input.email,
        name: input.name,
        username,
        passwordHash: await bcrypt.hash(input.password, 12),
        emailVerified: false
      },
      select: { id: true, email: true, name: true }
    });
    const token = await createVerificationToken(user.id);
    try {
      await sendVerification(user.email, user.name, token);
    } catch (error) {
      request.log.error({ errorCode: safeErrorCode(error) }, "Verification email could not be sent");
    }
    response.status(202).json({ message: genericVerificationMessage });
  })
);

routes.post(
  "/login",
  rateLimit("login", 10, 15 * 60, ["ip", "email"]),
  asyncHandler(async (request, response) => {
    const input = login.parse(request.body);
    const user = await db.user.findUnique({ where: { email: input.email } });
    if (!user?.passwordHash || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new HttpError(401, "Email or password is incorrect");
    }
    if (!user.emailVerified) throw new HttpError(403, "Please verify your email address before signing in.");
    await issueSession(user.id, response, user.sessionVersion, db);
    response.json({ user: { id: user.id, email: user.email, name: user.name, username: user.username, avatarUrl: user.avatarUrl } });
  })
);

routes.get("/verify-email", asyncHandler(async (request, response) => {
  if (typeof request.query.token !== "string" || request.query.token.length < 32 || request.query.token.length > 128) {
    throw new HttpError(400, "Verification link is invalid or expired.");
  }
  const now = new Date();
  const token = await db.verificationToken.findUnique({
    where: { tokenHash: hashAuthToken(request.query.token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true, user: { select: { email: true } } }
  });
  if (!token || token.usedAt || token.expiresAt <= now) throw new HttpError(400, "Verification link is invalid or expired.");
  await consumeRateLimit("verify-email", "email", token.user.email, 10, 15 * 60);
  await db.$transaction(async (transaction) => {
    const consumed = await transaction.verificationToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now }
    });
    if (consumed.count !== 1) throw new HttpError(400, "Verification link is invalid or expired.");
    await transaction.user.update({ where: { id: token.userId }, data: { emailVerified: true } });
    await transaction.verificationToken.updateMany({
      where: { userId: token.userId, usedAt: null },
      data: { usedAt: now }
    });
  });
  response.json({ message: "Email verified. You can now sign in." });
}));

routes.post(
  "/resend-verification",
  rateLimit("resend-verification", 5, 60 * 60, ["ip", "email"]),
  asyncHandler(async (request, response) => {
    const { email } = emailInput.parse(request.body);
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, emailVerified: true }
    });
    if (user && !user.emailVerified) {
      const token = await createVerificationToken(user.id);
      try {
        await sendVerification(user.email, user.name, token);
      } catch (error) {
        request.log.error({ errorCode: safeErrorCode(error) }, "Verification email could not be sent");
      }
    }
    response.json({ message: genericVerificationMessage });
  })
);

routes.post(
  "/request-password-reset",
  rateLimit("request-password-reset", 10, 60 * 60, ["ip", "email"]),
  asyncHandler(async (request, response) => {
    const { email } = emailInput.parse(request.body);
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, passwordHash: true }
    });
    if (user?.passwordHash) {
      const token = await createPasswordResetToken(user.id);
      try {
        await sendPasswordReset(user.email, user.name, token);
      } catch (error) {
        request.log.error({ errorCode: safeErrorCode(error) }, "Password reset email could not be sent");
      }
    }
    response.json({ message: genericResetMessage });
  })
);

routes.post(
  "/reset-password",
  rateLimit("reset-password", 10, 15 * 60, ["ip"]),
  asyncHandler(async (request, response) => {
    const input = resetInput.parse(request.body);
    const now = new Date();
    const token = await db.passwordResetToken.findUnique({
      where: { tokenHash: hashAuthToken(input.token) },
      include: { user: { select: { email: true } } }
    });
    if (!token || token.usedAt || token.expiresAt <= now) throw new HttpError(400, "Password reset link is invalid or expired.");
    await consumeRateLimit("reset-password", "email", token.user.email, 5, 15 * 60);
    const passwordHash = await bcrypt.hash(input.password, 12);
    await db.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now }
      });
      if (consumed.count !== 1) throw new HttpError(400, "Password reset link is invalid or expired.");
      await transaction.user.update({
        where: { id: token.userId },
        data: { passwordHash, sessionVersion: { increment: 1 } }
      });
      await transaction.userSession.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: now }
      });
      await transaction.passwordResetToken.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: now }
      });
      await transaction.verificationToken.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: now }
      });
    });
    response.json({ message: "Password updated. Please sign in with your new password." });
  })
);

routes.post("/logout", asyncHandler(async (request, response) => {
  await revokeCurrentSession(request, response, db);
  response.status(204).end();
}));

routes.get("/me", authenticateMiddleware, asyncHandler(async (request, response) => {
  const user = await db.user.findUnique({
    where: { id: request.userId },
    select: {
      id: true, email: true, name: true, username: true, avatarUrl: true, bio: true,
      passwordHash: true, googleSubject: true
    }
  });
  if (!user) throw new HttpError(401, "Account no longer exists");
  response.json({
    user: {
      id: user.id, email: user.email, name: user.name, username: user.username,
      avatarUrl: user.avatarUrl, bio: user.bio,
      linkedAccounts: { google: Boolean(user.googleSubject), password: Boolean(user.passwordHash) }
    }
  });
}));

routes.patch("/me", authenticateMiddleware, asyncHandler(async (request, response) => {
  const input = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    bio: z.string().trim().max(500).optional(),
    avatarUrl: z.union([
      z.literal(""),
      z.string().url().max(2048).refine((value) => {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
      }, "Avatar URLs must use HTTPS and contain no credentials")
    ]).optional()
  }).parse(request.body);
  const user = await db.user.update({
    where: { id: request.userId },
    data: {
      name: input.name,
      bio: input.bio,
      avatarUrl: input.avatarUrl === undefined ? undefined : input.avatarUrl || null
    },
    select: { id: true, email: true, name: true, username: true, avatarUrl: true, bio: true }
  });
  response.json({ user });
}));

routes.get("/sessions", authenticateMiddleware, asyncHandler(async (request, response) => {
  const sessions = await db.userSession.findMany({
    where: { userId: request.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: "desc" },
    select: { id: true, createdAt: true, lastUsedAt: true, expiresAt: true }
  });
  response.json({
    sessions: sessions.map((session) => ({
      ...session,
      current: session.id === request.sessionId
    }))
  });
}));

routes.delete("/sessions/:id", authenticateMiddleware, asyncHandler(async (request, response) => {
  const result = await db.userSession.updateMany({
    where: { id: request.params.id, userId: request.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() }
  });
  if (result.count !== 1) throw new HttpError(404, "Session not found");
  if (request.params.id === request.sessionId) clearSession(response);
  response.status(204).end();
}));

routes.post("/logout-all", authenticateMiddleware, asyncHandler(async (request, response) => {
  const now = new Date();
  await db.$transaction([
    db.user.update({ where: { id: request.userId }, data: { sessionVersion: { increment: 1 } } }),
    db.userSession.updateMany({ where: { userId: request.userId, revokedAt: null }, data: { revokedAt: now } })
  ]);
  clearSession(response);
  clearOAuthState(response);
  response.status(204).end();
}));

routes.delete(
  "/account",
  rateLimit("account-delete", 3, 60 * 60, ["ip"]),
  authenticateMiddleware,
  asyncHandler(async (request, response) => {
    const userId = request.userId!;
    const ownedPublications = await db.publication.findMany({
      where: { createdById: userId },
      select: { name: true }
    });
    if (ownedPublications.length) {
      throw new HttpError(409, "Transfer ownership of your publications before deleting your account.");
    }

    const investigationIds = await db.investigation.findMany({
      where: { ownerId: userId },
      select: { id: true }
    });
    const sourceIds = await db.source.findMany({
      where: { createdById: userId },
      select: { id: true }
    });
    const sourcesFromInvestigations = investigationIds.length
      ? await db.investigationSource.findMany({
        where: { investigationId: { in: investigationIds.map(({ id }) => id) } },
        select: { sourceId: true }
      })
      : [];
    const privateSourceIds = [...new Set([
      ...sourceIds.map(({ id }) => id),
      ...sourcesFromInvestigations.map(({ sourceId }) => sourceId)
    ])];
    const files = await db.sourceFile.findMany({
      where: {
        OR: [
          { uploaderId: userId },
          ...(privateSourceIds.length ? [{ sourceId: { in: privateSourceIds } }] : [])
        ]
      },
      select: { storageKey: true }
    });
    for (const file of files) await deletePrivateFile(file.storageKey);

    const publiclyReferencedSources = privateSourceIds.length
      ? await db.articleSource.findMany({
        where: {
          sourceId: { in: privateSourceIds },
          article: { status: ArticleStatus.PUBLISHED }
        },
        select: { sourceId: true }
      })
      : [];
    const retainedSourceIds = new Set(publiclyReferencedSources.map(({ sourceId }) => sourceId));
    const removedSourceIds = privateSourceIds.filter((id) => !retainedSourceIds.has(id));
    const deletedEmail = `deleted-${userId}@deleted.fieldnotes.invalid`;

    await db.$transaction(async (transaction) => {
      await transaction.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      await transaction.userSession.deleteMany({ where: { userId } });
      await transaction.sourceFile.deleteMany({
        where: {
          OR: [
            { uploaderId: userId },
            ...(privateSourceIds.length ? [{ sourceId: { in: privateSourceIds } }] : [])
          ]
        }
      });
      if (removedSourceIds.length) {
        await transaction.source.deleteMany({ where: { id: { in: removedSourceIds } } });
      }
      if (retainedSourceIds.size) {
        await transaction.source.updateMany({
          where: { id: { in: [...retainedSourceIds] } },
          data: {
            titleCipher: "",
            originalUrlCipher: "",
            publisherCipher: "",
            authorNameCipher: "",
            descriptionCipher: ""
          }
        });
      }
      await transaction.investigation.deleteMany({ where: { ownerId: userId } });
      await transaction.investigationMember.deleteMany({ where: { userId } });
      await transaction.researchNote.deleteMany({ where: { authorId: userId } });
      await transaction.timelineEntry.deleteMany({ where: { authorId: userId } });
      await transaction.article.deleteMany({
        where: { authorId: userId, status: { not: ArticleStatus.PUBLISHED } }
      });
      await transaction.articleVersion.deleteMany({ where: { authorId: userId } });
      await transaction.reviewComment.deleteMany({ where: { authorId: userId } });
      await transaction.verificationToken.deleteMany({ where: { userId } });
      await transaction.passwordResetToken.deleteMany({ where: { userId } });
      await transaction.publicationMember.deleteMany({ where: { userId } });
      await transaction.user.update({
        where: { id: userId },
        data: {
          email: deletedEmail,
          name: "Former FIELDNOTES contributor",
          bio: "",
          avatarUrl: null,
          passwordHash: null,
          googleSubject: null,
          emailVerified: false,
          deletedAt: new Date(),
          sessionVersion: { increment: 1 }
        }
      });
    });
    clearSession(response);
    clearOAuthState(response);
    response.status(204).end();
  })
);

routes.get("/google", (_request, response) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(503, "Google sign-in is not configured");
  const state = randomBytes(24).toString("hex");
  response.cookie("fieldnotes_oauth_state", state, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
    path: "/"
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  }).toString();
  response.redirect(url.toString());
});

routes.get("/google/callback", asyncHandler(async (request, response) => {
  const expected = request.cookies?.fieldnotes_oauth_state;
  const received = typeof request.query.state === "string" ? request.query.state : "";
  if (!expected || !received || expected.length !== received.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(received))) {
    throw new HttpError(400, "OAuth state validation failed");
  }
  response.clearCookie("fieldnotes_oauth_state", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  if (typeof request.query.code !== "string") throw new HttpError(400, "Google did not return an authorization code");

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: request.query.code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code"
    })
  });
  if (!tokenResponse.ok) throw new HttpError(401, "Google sign-in could not be completed");
  const tokenBody = await tokenResponse.json() as { access_token?: string };
  if (!tokenBody.access_token) throw new HttpError(401, "Google did not issue an access token");
  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${tokenBody.access_token}` }
  });
  if (!profileResponse.ok) throw new HttpError(401, "Google profile could not be retrieved");
  const profile = await profileResponse.json() as { sub?: string; email?: string; name?: string; picture?: string; email_verified?: boolean };
  if (!profile.sub || !profile.email || !profile.email_verified) throw new HttpError(401, "A verified Google email is required");

  const accountBySubject = await db.user.findUnique({ where: { googleSubject: profile.sub } });
  const accountByEmail = accountBySubject
    ? null
    : await db.user.findUnique({ where: { email: profile.email.toLowerCase() } });
  let user = resolveGoogleAccount(accountBySubject, accountByEmail);
  if (!user) {
    if (!isPublicSignupAllowed(env.NODE_ENV, env.ALLOW_PUBLIC_SIGNUP)) {
      throw new HttpError(403, "New account registration is disabled");
    }
    const base = slugify(profile.email.split("@")[0]).replace(/-/g, "_").slice(0, 25) || "journalist";
    let username = base;
    for (let suffix = 1; await db.user.findUnique({ where: { username }, select: { id: true } }); suffix += 1) {
      username = `${base.slice(0, 25 - String(suffix).length)}${suffix}`;
    }
    user = await db.user.create({
      data: {
        email: profile.email.toLowerCase(),
        name: profile.name || profile.email.split("@")[0],
        username,
        googleSubject: profile.sub,
        avatarUrl: profile.picture,
        emailVerified: true
      }
    });
  }

  await issueSession(user.id, response);
  response.redirect(new URL("/studio", env.WEB_ORIGIN).toString());
}));
return routes;
}

export const authRoutes = createAuthRoutes();
