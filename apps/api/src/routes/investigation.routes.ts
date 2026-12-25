import { Router } from "express";
import { ArticleStatus, SourceStatus, SourceType } from "../generated/prisma/client";
import { z } from "zod";
import { database } from "../config/database";
import { decrypt, encrypt } from "../config/encryption";
import { authenticate } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { requireInvestigationAccess } from "../services/access";
import { deletePrivateFile } from "../services/storage";

export const investigationRoutes = Router();
investigationRoutes.use(authenticate);

investigationRoutes.get("/", asyncHandler(async (request, response) => {
  const investigations = await database.investigation.findMany({
    where: { members: { some: { userId: request.userId } } },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { sourceLinks: true, notes: true, articles: true } } }
  });
  response.json({
    investigations: investigations.map(({ titleCipher, descriptionCipher, ...item }) => ({
      ...item,
      title: decrypt(titleCipher),
      description: decrypt(descriptionCipher)
    }))
  });
}));

investigationRoutes.post("/", asyncHandler(async (request, response) => {
  const input = z.object({
    title: z.string().trim().min(3).max(180),
    description: z.string().max(5000).default("")
  }).parse(request.body);
  const investigation = await database.investigation.create({
    data: {
      titleCipher: encrypt(input.title),
      descriptionCipher: encrypt(input.description),
      ownerId: request.userId!,
      members: { create: { userId: request.userId!, role: "OWNER" } }
    }
  });
  response.status(201).json({
    investigation: {
      id: investigation.id, title: input.title, description: input.description,
      status: investigation.status, createdAt: investigation.createdAt, updatedAt: investigation.updatedAt
    }
  });
}));

investigationRoutes.get("/:id", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const investigation = await database.investigation.findUnique({
    where: { id: request.params.id },
    include: {
      _count: { select: { sourceLinks: true, notes: true, articles: true } },
      sourceLinks: {
        include: { source: { include: { files: { select: { id: true, originalNameCipher: true, mimeType: true, sizeBytes: true } } } } },
        orderBy: { addedAt: "desc" }
      },
      notes: { orderBy: { updatedAt: "desc" } },
      timeline: { orderBy: { occurredAt: "desc" } },
      articles: { select: { id: true, title: true, status: true, updatedAt: true }, orderBy: { updatedAt: "desc" } }
    }
  });
  if (!investigation) throw new HttpError(404, "Investigation not found");
  const {
    sourceLinks, notes: storedNotes, timeline: storedTimeline, articles: _articles,
    titleCipher: _titleCipher, descriptionCipher: _descriptionCipher, ...investigationData
  } = investigation;
  response.json({
    investigation: {
      ...investigationData,
      title: decrypt(investigation.titleCipher),
      description: decrypt(investigation.descriptionCipher),
      timeline: storedTimeline.map(({ titleCipher, descriptionCipher, ...entry }) => ({
        ...entry,
        title: decrypt(titleCipher),
        description: decrypt(descriptionCipher)
      }))
    },
    sources: sourceLinks.map(({ source }) => ({
      ...source,
      title: decrypt(source.titleCipher),
      originalUrl: decrypt(source.originalUrlCipher) || null,
      publisher: decrypt(source.publisherCipher) || null,
      authorName: decrypt(source.authorNameCipher) || null,
      description: decrypt(source.descriptionCipher),
      titleCipher: undefined,
      originalUrlCipher: undefined,
      publisherCipher: undefined,
      authorNameCipher: undefined,
      descriptionCipher: undefined,
      files: source.files.map(({ originalNameCipher, ...file }) => ({ ...file, originalName: decrypt(originalNameCipher) }))
    })),
    notes: storedNotes.map(({ titleCipher, contentCipher, ...note }) => ({
      ...note,
      title: decrypt(titleCipher),
      content: decrypt(contentCipher)
    }))
  });
}));

investigationRoutes.patch("/:id", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const input = z.object({
    title: z.string().trim().min(3).max(180).optional(),
    description: z.string().max(5000).optional(),
    status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]).optional()
  }).parse(request.body);
  const investigation = await database.investigation.update({
    where: { id: request.params.id },
    data: {
      titleCipher: input.title === undefined ? undefined : encrypt(input.title),
      descriptionCipher: input.description === undefined ? undefined : encrypt(input.description),
      status: input.status
    }
  });
  response.json({
    investigation: {
      ...investigation,
      title: decrypt(investigation.titleCipher),
      description: decrypt(investigation.descriptionCipher),
      titleCipher: undefined,
      descriptionCipher: undefined
    }
  });
}));

investigationRoutes.delete("/:id", asyncHandler(async (request, response) => {
  const investigation = await database.investigation.findUnique({
    where: { id: request.params.id },
    select: { id: true, ownerId: true, sourceLinks: { select: { sourceId: true } } }
  });
  if (!investigation || investigation.ownerId !== request.userId) {
    throw new HttpError(404, "Investigation not found");
  }
  const sourceIds = investigation.sourceLinks.map(({ sourceId }) => sourceId);
  const privateSources = sourceIds.length
    ? await database.source.findMany({
      where: {
        id: { in: sourceIds },
        createdById: request.userId,
        investigations: { every: { investigationId: request.params.id } },
        articleReferences: { none: { article: { status: ArticleStatus.PUBLISHED } } }
      },
      select: { id: true }
    })
    : [];
  const privateSourceIds = privateSources.map(({ id }) => id);
  const files = privateSourceIds.length
    ? await database.sourceFile.findMany({
      where: { sourceId: { in: privateSourceIds } },
      select: { storageKey: true }
    })
    : [];
  for (const file of files) await deletePrivateFile(file.storageKey);
  await database.$transaction(async (transaction) => {
    if (privateSourceIds.length) {
      await transaction.sourceFile.deleteMany({ where: { sourceId: { in: privateSourceIds } } });
      await transaction.source.deleteMany({ where: { id: { in: privateSourceIds } } });
    }
    await transaction.investigation.delete({ where: { id: investigation.id } });
  });
  response.status(204).end();
}));

investigationRoutes.post("/:id/sources", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const input = z.object({
    title: z.string().trim().min(1).max(240),
    type: z.nativeEnum(SourceType).default(SourceType.OTHER),
    status: z.nativeEnum(SourceStatus).default(SourceStatus.UNREVIEWED),
    originalUrl: z.string().url().max(2048).optional().or(z.literal("")),
    publisher: z.string().max(200).optional(),
    authorName: z.string().max(200).optional(),
    description: z.string().max(20_000).default("")
  }).parse(request.body);
  const { title, type, status, originalUrl, publisher, authorName, description } = input;
  const source = await database.source.create({
    data: {
      titleCipher: encrypt(title),
      type,
      status,
      originalUrlCipher: encrypt(originalUrl || ""),
      publisherCipher: encrypt(publisher || ""),
      authorNameCipher: encrypt(authorName || ""),
      createdById: request.userId!,
      descriptionCipher: encrypt(description),
      investigations: { create: { investigationId: request.params.id } }
    }
  });
  response.status(201).json({
    source: {
      id: source.id, title, type: source.type, status: source.status,
      originalUrl: originalUrl || null, publisher: publisher || null,
      authorName: authorName || null, description, createdAt: source.createdAt
    }
  });
}));

investigationRoutes.post("/:id/notes", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const input = z.object({
    title: z.string().trim().min(1).max(180),
    content: z.string().min(1).max(50_000)
  }).parse(request.body);
  const note = await database.researchNote.create({
    data: { investigationId: request.params.id, authorId: request.userId!, titleCipher: encrypt(input.title), contentCipher: encrypt(input.content) }
  });
  response.status(201).json({ note: { id: note.id, title: input.title, content: input.content, updatedAt: note.updatedAt } });
}));

investigationRoutes.patch("/:id/notes/:noteId", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const note = await database.researchNote.findFirst({
    where: { id: request.params.noteId, investigationId: request.params.id, authorId: request.userId },
    select: { id: true }
  });
  if (!note) throw new HttpError(404, "Research note not found");
  const input = z.object({
    title: z.string().trim().min(1).max(180).optional(),
    content: z.string().min(1).max(50_000).optional()
  }).refine((value) => value.title !== undefined || value.content !== undefined, "Provide a title or note body").parse(request.body);
  const updated = await database.researchNote.update({
    where: { id: note.id },
    data: {
      titleCipher: input.title === undefined ? undefined : encrypt(input.title),
      contentCipher: input.content === undefined ? undefined : encrypt(input.content)
    }
  });
  response.json({
    note: {
      id: updated.id,
      title: decrypt(updated.titleCipher),
      content: decrypt(updated.contentCipher),
      updatedAt: updated.updatedAt
    }
  });
}));

investigationRoutes.delete("/:id/notes/:noteId", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const removed = await database.researchNote.deleteMany({
    where: { id: request.params.noteId, investigationId: request.params.id, authorId: request.userId }
  });
  if (removed.count !== 1) throw new HttpError(404, "Research note not found");
  response.status(204).end();
}));

investigationRoutes.post("/:id/timeline", asyncHandler(async (request, response) => {
  await requireInvestigationAccess(request.userId!, request.params.id);
  const input = z.object({
    title: z.string().trim().min(1).max(180),
    description: z.string().max(5000).default(""),
    occurredAt: z.coerce.date(),
    datePrecision: z.enum(["DAY", "MONTH", "YEAR", "APPROXIMATE"]).default("DAY")
  }).parse(request.body);
  const entry = await database.timelineEntry.create({
    data: {
      titleCipher: encrypt(input.title),
      descriptionCipher: encrypt(input.description),
      occurredAt: input.occurredAt,
      datePrecision: input.datePrecision,
      investigationId: request.params.id,
      authorId: request.userId!
    }
  });
  response.status(201).json({
    entry: {
      id: entry.id, title: input.title, description: input.description,
      occurredAt: entry.occurredAt, datePrecision: entry.datePrecision
    }
  });
}));
