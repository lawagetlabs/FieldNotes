import { Router } from "express";
import multer from "multer";
import { database } from "../config/database";
import { decrypt, encrypt } from "../config/encryption";
import { env } from "../config/env";
import { authenticate } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { deletePrivateFile, readPrivateFile, storePrivateFile } from "../services/storage";

export const fileRoutes = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1 }
});
const acceptedMimeTypes = new Set([
  "application/pdf", "image/jpeg", "image/png", "image/webp",
  "text/plain", "text/csv", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]);

function matchesFileSignature(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === "application/pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/webp") {
    return buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return buffer.subarray(0, 2).toString("ascii") === "PK" &&
      buffer.includes(Buffer.from("[Content_Types].xml")) &&
      buffer.includes(Buffer.from("word/document.xml"));
  }
  if (mimeType === "text/plain" || mimeType === "text/csv") {
    if (buffer.includes(0)) return false;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

fileRoutes.use(authenticate);

fileRoutes.post("/:sourceId", upload.single("file"), asyncHandler(async (request, response) => {
  const file = request.file;
  if (!file) throw new HttpError(400, "Choose a file to upload");
  if (!acceptedMimeTypes.has(file.mimetype)) throw new HttpError(415, "File type is not supported");
  if (!matchesFileSignature(file.mimetype, file.buffer)) throw new HttpError(415, "File contents do not match a supported file type");
  const source = await database.source.findFirst({
    where: {
      id: request.params.sourceId,
      OR: [
        { createdById: request.userId },
        { investigations: { some: { investigation: { members: { some: { userId: request.userId } } } } } }
      ]
    },
    select: { id: true }
  });
  if (!source) throw new HttpError(404, "Source not found");

  const storageKey = await storePrivateFile(Buffer.from(encrypt(file.buffer.toString("base64")), "utf8"));
  let record;
  try {
    record = await database.sourceFile.create({
      data: {
        sourceId: source.id,
        uploaderId: request.userId!,
        storageKey,
        originalNameCipher: encrypt(file.originalname.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 255)),
        mimeType: file.mimetype,
        sizeBytes: file.size
      },
      select: { id: true, originalNameCipher: true, mimeType: true, sizeBytes: true, createdAt: true }
    });
  } catch (error) {
    try {
      await deletePrivateFile(storageKey);
    } catch (cleanupError) {
      request.log.error({ cleanupError, sourceId: source.id }, "Failed to remove an orphaned private upload");
    }
    throw error;
  }
  response.status(201).json({
    file: {
      id: record.id, originalName: decrypt(record.originalNameCipher),
      mimeType: record.mimeType, sizeBytes: record.sizeBytes, createdAt: record.createdAt
    }
  });
}));

fileRoutes.get("/:fileId/content", asyncHandler(async (request, response) => {
  const file = await database.sourceFile.findUnique({
    where: { id: request.params.fileId },
    include: { source: { select: { id: true, createdById: true, investigations: { select: { investigationId: true } } } } }
  });
  if (!file) throw new HttpError(404, "File not found");
  if (file.source.createdById !== request.userId) {
    const membership = await database.investigationMember.findFirst({
      where: {
        userId: request.userId!,
        investigationId: { in: file.source.investigations.map(({ investigationId }) => investigationId) }
      },
      select: { investigationId: true }
    });
    if (!membership) throw new HttpError(404, "File not found");
  }

  const plaintext = decrypt((await readPrivateFile(file.storageKey)).toString("utf8"));
  const content = Buffer.from(plaintext, "base64");
  response.setHeader("Content-Type", file.mimeType);
  response.setHeader("Content-Length", content.byteLength);
  const originalName = decrypt(file.originalNameCipher).replace(/["\r\n]/g, "_");
  response.setHeader("Content-Disposition", `attachment; filename="${originalName}"`);
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "private, no-store");
  response.send(content);
}));

fileRoutes.delete("/:fileId", asyncHandler(async (request, response) => {
  const file = await database.sourceFile.findUnique({
    where: { id: request.params.fileId },
    include: { source: { select: { createdById: true, investigations: { select: { investigationId: true } } } } }
  });
  if (!file) throw new HttpError(404, "File not found");
  if (file.source.createdById !== request.userId) {
    const membership = await database.investigationMember.findFirst({
      where: {
        userId: request.userId!,
        investigationId: { in: file.source.investigations.map(({ investigationId }) => investigationId) }
      },
      select: { investigationId: true }
    });
    if (!membership) throw new HttpError(404, "File not found");
  }
  await deletePrivateFile(file.storageKey);
  await database.sourceFile.delete({ where: { id: file.id } });
  response.status(204).end();
}));
