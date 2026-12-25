import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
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

export async function issueSession(userId: string, response: Response): Promise<void> {
  const token = jwt.sign({}, secret, { subject: userId, expiresIn: "2h", algorithm: "HS256" });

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

export async function authenticate(request: Request, response: Response, next: NextFunction): Promise<void> {
  const token = request.cookies?.[cookieName];
  if (!token) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      response.status(401).json({ error: "Invalid session" });
      return;
    }
    request.userId = payload.sub;
    next();
  } catch {
    clearSession(response);
    response.status(401).json({ error: "Session expired; please sign in again" });
  }
}
