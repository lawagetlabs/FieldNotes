import { randomBytes, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { database } from "../config/database";
import { env } from "../config/env";
import { authenticate, clearSession, issueSession } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { resolveGoogleAccount } from "../services/google-identity";
import { isPasswordSignupAllowed, isPublicSignupAllowed } from "../services/signup-policy";
import { slugify } from "../services/slug";

export const authRoutes = Router();
const registration = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
  name: z.string().trim().min(2).max(100),
  username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  password: z.string().min(12).max(128)
});
const login = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), password: z.string().min(1).max(128) });

authRoutes.post("/register", asyncHandler(async (request, response) => {
  if (!isPasswordSignupAllowed(env.NODE_ENV, env.ALLOW_PUBLIC_SIGNUP, env.ALLOW_PASSWORD_SIGNUP)) {
    throw new HttpError(403, "Password registration is disabled");
  }
  const input = registration.parse(request.body);
  const existing = await database.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new HttpError(409, "An account with that email already exists");

  const baseUsername = slugify(input.username ?? input.email.split("@")[0]).replace(/-/g, "_").slice(0, 25);
  let username = baseUsername.length >= 3 ? baseUsername : `user_${baseUsername}`;
  for (let suffix = 1; await database.user.findUnique({ where: { username }, select: { id: true } }); suffix += 1) {
    username = `${baseUsername.slice(0, 25 - String(suffix).length)}${suffix}`;
  }

  const user = await database.user.create({
    data: {
      email: input.email,
      name: input.name,
      username,
      passwordHash: await bcrypt.hash(input.password, 12)
    },
    select: { id: true, email: true, name: true, username: true, avatarUrl: true }
  });
  await issueSession(user.id, response);
  response.status(201).json({ user });
}));

authRoutes.post("/login", asyncHandler(async (request, response) => {
  const input = login.parse(request.body);
  const user = await database.user.findUnique({ where: { email: input.email } });
  if (!user?.passwordHash || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect");
  }
  await issueSession(user.id, response);
  response.json({ user: { id: user.id, email: user.email, name: user.name, username: user.username, avatarUrl: user.avatarUrl } });
}));

authRoutes.post("/logout", (_request, response) => {
  clearSession(response);
  response.status(204).end();
});

authRoutes.get("/me", authenticate, asyncHandler(async (request, response) => {
  const user = await database.user.findUnique({
    where: { id: request.userId },
    select: { id: true, email: true, name: true, username: true, avatarUrl: true }
  });
  if (!user) throw new HttpError(401, "Account no longer exists");
  response.json({ user });
}));

authRoutes.get("/google", (_request, response) => {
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

authRoutes.get("/google/callback", asyncHandler(async (request, response) => {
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

  const accountBySubject = await database.user.findUnique({ where: { googleSubject: profile.sub } });
  const accountByEmail = accountBySubject
    ? null
    : await database.user.findUnique({ where: { email: profile.email.toLowerCase() } });
  let user = resolveGoogleAccount(accountBySubject, accountByEmail);
  if (!user) {
    if (!isPublicSignupAllowed(env.NODE_ENV, env.ALLOW_PUBLIC_SIGNUP)) {
      throw new HttpError(403, "New account registration is disabled");
    }
    const base = slugify(profile.email.split("@")[0]).replace(/-/g, "_").slice(0, 25) || "journalist";
    let username = base;
    for (let suffix = 1; await database.user.findUnique({ where: { username }, select: { id: true } }); suffix += 1) {
      username = `${base.slice(0, 25 - String(suffix).length)}${suffix}`;
    }
    user = await database.user.create({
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
