import type { ErrorRequestHandler, Request, Response } from "express";
import { ZodError } from "zod";
import multer from "multer";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function asyncHandler(
  handler: (request: Request, response: Response) => Promise<unknown>
) {
  return (request: Request, response: Response, next: (error?: unknown) => void): void => {
    void handler(request, response).catch(next);
  };
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    response.status(status).json({ error: status === 413 ? "File exceeds the 20 MB upload limit" : "Upload request is invalid" });
    return;
  }
  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed") {
    response.status(400).json({ error: "Request body contains invalid JSON" });
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
    response.status(409).json({ error: "That record already exists" });
    return;
  }
  console.error("Unhandled request error", error);
  response.status(500).json({ error: "An unexpected error occurred" });
};
