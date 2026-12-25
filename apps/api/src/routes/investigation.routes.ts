import { Router } from "express";
import { SourceStatus, SourceType } from "../generated/prisma/client";
import { z } from "zod";
import { database } from "../config/database";
import { decrypt, encrypt } from "../config/encryption";
import { authenticate } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { requireInvestigationAccess } from "../services/access";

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
