import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { database } from "../config/database";
import { env } from "../config/env";

const secret = env.SESSION_SECRET || env.JWT_SECRET;
const cookieName = "fieldnotes_session";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export async function issueSession(userId: string, response: Response, sessionVersion?: number): Promise<void> {
  let version = sessionVersion;
  if (version === undefined) {
    const user = await database.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
    if (!user) throw new Error("Cannot create a session for an unknown user");
    version = user.sessionVersion;
  }
  const token = jwt.sign({ sv: version }, secret, { subject: userId, expiresIn: "2h", algorithm: "HS256" });

  response.cookie(cookieName, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 2 * 60 * 60 * 1000,
    path: "/"
  });
}

export function clearSession(response: Response): void {
  response.clearCookie(cookieName, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/" });
}

export function createAuthenticate(databaseClient: typeof database) {
return async function authenticate(request: Request, response: Response, next: NextFunction): Promise<void> {
  const token = request.cookies?.[cookieName];
  if (!token) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    clearSession(response);
    response.status(401).json({ error: "Session expired; please sign in again" });
    return;
  }
  if (typeof payload === "string" || typeof payload.sub !== "string") {
    clearSession(response);
    response.status(401).json({ error: "Invalid session" });
    return;
  }
  try {
    const user = await databaseClient.user.findUnique({
      where: { id: payload.sub },
      select: { sessionVersion: true }
    });
    const tokenVersion = typeof payload.sv === "number" ? payload.sv : 0;
    if (!user || tokenVersion !== user.sessionVersion) {
      clearSession(response);
      response.status(401).json({ error: "Session expired; please sign in again" });
      return;
    }
    request.userId = payload.sub;
    next();
  } catch (error) {
    next(error);
  }
};
}

export const authenticate = createAuthenticate(database);
