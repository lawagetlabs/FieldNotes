import { ArticleFormat, ArticleStatus, EditorialSection, MemberRole, SubmissionStatus } from "../generated/prisma/client";
import { Router } from "express";
import { z } from "zod";
import { database } from "../config/database";
import { decrypt, encrypt } from "../config/encryption";
import { notifications } from "../config/queue";
import { authenticate } from "../middleware/authenticate";
import { asyncHandler, HttpError } from "../middleware/errors";
import { requireInvestigationAccess, requirePublicationRole } from "../services/access";
import { buildPublicArticleWhere } from "../services/discovery";
import { slugify } from "../services/slug";
import { editorialSections } from "../services/taxonomy";

export const platformRoutes = Router();

platformRoutes.get("/public/articles", asyncHandler(async (request, response) => {
  const input = z.object({
    q: z.string().trim().max(100).optional(),
    section: z.nativeEnum(EditorialSection).optional(),
    format: z.nativeEnum(ArticleFormat).optional(),
    topic: z.string().trim().min(1).max(80).optional(),
    publication: z.string().trim().min(1).max(100).optional(),
    author: z.string().trim().min(1).max(30).optional(),
    since: z.enum(["7d", "30d", "365d"]).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12)
  }).parse(request.query);
  const where = buildPublicArticleWhere(input);
  const [articles, total] = await Promise.all([
    database.article.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      select: {
        id: true, title: true, slug: true, subtitle: true, excerpt: true, publishedAt: true, section: true, format: true,
        author: { select: { name: true, username: true, avatarUrl: true } },
        publication: { select: { name: true, slug: true } },
        topics: { select: { topic: { select: { name: true, slug: true } } } }
      }
    }),
    database.article.count({ where })
  ]);
  response.json({ articles, pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) } });
}));

platformRoutes.get("/public/sections", asyncHandler(async (_request, response) => {
  const counts = await database.article.groupBy({
    by: ["section"],
    where: { status: ArticleStatus.PUBLISHED, publicationId: { not: null } },
    _count: { _all: true }
  });
  response.json({
    sections: editorialSections.map((section) => ({
      slug: section.slug,
      title: section.title,
      description: section.description,
      articleCount: counts.find((item) => item.section === section.value)?._count._all ?? 0
    }))
  });
}));

platformRoutes.get("/public/sitemap", asyncHandler(async (request, response) => {
  const input = z.object({
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(10_000).default(10_000)
  }).parse(request.query);
  const where = { status: ArticleStatus.PUBLISHED, publicationId: { not: null } };
  const [articles, total] = await Promise.all([
    database.article.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      select: {
        slug: true,
        publishedAt: true,
        publication: { select: { slug: true } }
      }
    }),
    database.article.count({ where })
  ]);
  response.json({
    articles,
    pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) }
  });
}));

platformRoutes.get("/public/topics", asyncHandler(async (_request, response) => {
  const topics = await database.topic.findMany({
    where: {
      articles: {
        some: { article: { status: ArticleStatus.PUBLISHED, publicationId: { not: null } } }
      }
    },
    orderBy: { name: "asc" },
    select: { name: true, slug: true }
  });
  response.json({ topics });
}));

platformRoutes.get("/public/topics/:slug", asyncHandler(async (request, response) => {
  const topic = await database.topic.findFirst({
    where: {
      slug: request.params.slug,
      articles: {
        some: { article: { status: ArticleStatus.PUBLISHED, publicationId: { not: null } } }
      }
    },
    select: { name: true, slug: true }
  });
  if (!topic) throw new HttpError(404, "Topic not found");
  response.json({ topic });
}));

platformRoutes.get("/public/publications", asyncHandler(async (request, response) => {
  const input = z.object({
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(50)
  }).parse(request.query);
  const [publications, total] = await Promise.all([
    database.publication.findMany({
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      select: {
        id: true, name: true, slug: true, description: true,
        _count: { select: { articles: { where: { status: ArticleStatus.PUBLISHED } } } }
      }
    }),
    database.publication.count()
  ]);
  response.json({ publications, pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) } });
}));

platformRoutes.get("/public/publications/:slug", asyncHandler(async (request, response) => {
  const publication = await database.publication.findUnique({
    where: { slug: request.params.slug },
    select: { id: true, name: true, slug: true, description: true, editorialPolicy: true }
  });
  if (!publication) throw new HttpError(404, "Publication not found");
  response.json({ publication });
}));

platformRoutes.get("/public/articles/:publicationSlug/:articleSlug", asyncHandler(async (request, response) => {
  const article = await database.article.findFirst({
    where: {
      slug: request.params.articleSlug,
      status: ArticleStatus.PUBLISHED,
      publication: { slug: request.params.publicationSlug }
    },
    select: {
      title: true,
      slug: true,
      subtitle: true,
      excerpt: true,
      bodyCipher: true,
      section: true,
      format: true,
      publishedAt: true,
      updatedAt: true,
      author: { select: { name: true, username: true, avatarUrl: true } },
      publication: { select: { name: true, slug: true, description: true } },
      references: { select: { publicLabel: true, publicNote: true, publicUrl: true } },
      topics: { select: { topic: { select: { name: true, slug: true } } } },
      corrections: {
        orderBy: { createdAt: "desc" },
        select: { id: true, category: true, description: true, createdAt: true }
      }
    }
  });
  if (!article) throw new HttpError(404, "Article not found");
  const { bodyCipher, references, topics, ...publicArticle } = article;
  response.json({
    article: {
      ...publicArticle,
      body: decrypt(bodyCipher),
      references,
      topics: topics.map(({ topic }) => topic)
    }
  });
}));

platformRoutes.get("/public/authors/:username", asyncHandler(async (request, response) => {
  const author = await database.user.findUnique({
    where: { username: request.params.username },
    select: { name: true, username: true, avatarUrl: true, bio: true, deletedAt: true }
  });
  if (!author) throw new HttpError(404, "Author not found");
  const { deletedAt, ...publicAuthor } = author;
  response.json({ author: { ...publicAuthor, accountDeleted: deletedAt !== null } });
}));

platformRoutes.use(authenticate);

platformRoutes.get("/dashboard", asyncHandler(async (request, response) => {
  const userId = request.userId!;
  const [investigations, articles, publications, recentArticles] = await Promise.all([
    database.investigation.count({ where: { members: { some: { userId } }, status: { not: "ARCHIVED" } } }),
    database.article.count({ where: { authorId: userId, status: { not: ArticleStatus.ARCHIVED } } }),
    database.publicationMember.count({ where: { userId } }),
    database.article.findMany({
      where: { authorId: userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { id: true, title: true, status: true, updatedAt: true, publication: { select: { name: true } } }
    })
  ]);
  response.json({ metrics: { investigations, articles, publications }, recentArticles });
}));

platformRoutes.get("/publications", asyncHandler(async (request, response) => {
  const publications = await database.publication.findMany({
    where: { members: { some: { userId: request.userId } } },
    include: { _count: { select: { articles: true } }, members: { where: { userId: request.userId }, select: { role: true } } },
    orderBy: { updatedAt: "desc" }
  });
  response.json({ publications });
}));

platformRoutes.get("/publications/:id/members", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER, MemberRole.EDITOR]);
  const members = await database.publicationMember.findMany({
    where: { publicationId: request.params.id },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: {
      role: true,
      createdAt: true,
      user: { select: { id: true, name: true, username: true, email: true } }
    }
  });
  response.json({ members: members.map(({ user, ...membership }) => ({ ...user, ...membership })) });
}));

platformRoutes.post("/publications/:id/members", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER]);
  const input = z.object({
    email: z.string().email().max(254).transform((value) => value.toLowerCase()),
    role: z.enum(["EDITOR", "CONTRIBUTOR", "READER"]).default("CONTRIBUTOR")
  }).parse(request.body);
  const user = await database.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, username: true, deletedAt: true }
  });
  if (!user || user.deletedAt) throw new HttpError(404, "No active FIELDNOTES account was found for that email");
  try {
    const membership = await database.publicationMember.create({
      data: { publicationId: request.params.id, userId: user.id, role: input.role },
      select: { role: true, createdAt: true }
    });
    response.status(201).json({ member: { id: user.id, name: user.name, username: user.username, ...membership } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new HttpError(409, "That account is already a publication member");
    }
    throw error;
  }
}));

platformRoutes.patch("/publications/:id/members/:userId", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER]);
  const input = z.object({ role: z.enum(["EDITOR", "CONTRIBUTOR", "READER"]) }).parse(request.body);
  const publication = await database.publication.findUnique({
    where: { id: request.params.id },
    select: { createdById: true }
  });
  if (!publication) throw new HttpError(404, "Publication not found");
  if (publication.createdById === request.params.userId) {
    throw new HttpError(409, "Transfer publication ownership before changing the owner's role");
  }
  const updated = await database.publicationMember.updateMany({
    where: { publicationId: request.params.id, userId: request.params.userId },
    data: { role: input.role }
  });
  if (updated.count !== 1) throw new HttpError(404, "Publication member not found");
  response.status(204).end();
}));

platformRoutes.delete("/publications/:id/members/:userId", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER]);
  const publication = await database.publication.findUnique({
    where: { id: request.params.id },
    select: { createdById: true }
  });
  if (!publication) throw new HttpError(404, "Publication not found");
  if (publication.createdById === request.params.userId) {
    throw new HttpError(409, "Transfer publication ownership before removing the owner");
  }
  const removed = await database.publicationMember.deleteMany({
    where: { publicationId: request.params.id, userId: request.params.userId }
  });
  if (removed.count !== 1) throw new HttpError(404, "Publication member not found");
  response.status(204).end();
}));

platformRoutes.post("/publications/:id/transfer", asyncHandler(async (request, response) => {
  const input = z.object({ userId: z.string().uuid() }).parse(request.body);
  const publication = await database.publication.findUnique({
    where: { id: request.params.id },
    select: { createdById: true }
  });
  if (!publication || publication.createdById !== request.userId) {
    throw new HttpError(404, "Publication not found");
  }
  if (input.userId === request.userId) throw new HttpError(400, "Choose a different publication member");
  const target = await database.publicationMember.findUnique({
    where: { publicationId_userId: { publicationId: request.params.id, userId: input.userId } },
    select: { role: true, user: { select: { deletedAt: true } } }
  });
  if (!target || target.user.deletedAt || (target.role !== MemberRole.OWNER && target.role !== MemberRole.EDITOR)) {
    throw new HttpError(400, "The new owner must be an active owner or editor of this publication");
  }
  await database.$transaction([
    database.publication.update({
      where: { id: request.params.id },
      data: { createdById: input.userId }
    }),
    database.publicationMember.update({
      where: { publicationId_userId: { publicationId: request.params.id, userId: input.userId } },
      data: { role: MemberRole.OWNER }
    }),
    database.publicationMember.update({
      where: { publicationId_userId: { publicationId: request.params.id, userId: request.userId! } },
      data: { role: MemberRole.EDITOR }
    })
  ]);
  response.status(204).end();
}));

platformRoutes.post("/publications", asyncHandler(async (request, response) => {
  const input = z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().max(2000).default(""),
    editorialPolicy: z.string().max(5000).default("")
  }).parse(request.body);
  const baseSlug = slugify(input.name);
  let slug = baseSlug;
  for (let suffix = 2; await database.publication.findUnique({ where: { slug }, select: { id: true } }); suffix += 1) {
    slug = `${baseSlug}-${suffix}`;
  }
  const publication = await database.publication.create({
    data: {
      ...input,
      slug,
      createdById: request.userId!,
      members: { create: { userId: request.userId!, role: MemberRole.OWNER } }
    }
  });
  response.status(201).json({ publication });
}));

platformRoutes.patch("/publications/:id", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER, MemberRole.EDITOR]);
  const input = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().max(2000).optional(),
    editorialPolicy: z.string().max(5000).optional()
  }).parse(request.body);
  const publication = await database.publication.update({
    where: { id: request.params.id },
    data: input
  });
  response.json({ publication });
}));

platformRoutes.delete("/publications/:id", asyncHandler(async (request, response) => {
  await requirePublicationRole(request.userId!, request.params.id, [MemberRole.OWNER]);
  const articleCount = await database.article.count({ where: { publicationId: request.params.id } });
  if (articleCount) throw new HttpError(409, "A publication with stories cannot be deleted");
  await database.publication.delete({ where: { id: request.params.id } });
  response.status(204).end();
}));

platformRoutes.get("/articles", asyncHandler(async (request, response) => {
  const articles = await database.article.findMany({
    where: { authorId: request.userId, status: { not: ArticleStatus.ARCHIVED } },
    orderBy: { updatedAt: "desc" },
    include: {
      publication: { select: { name: true } },
      topics: { select: { topic: { select: { name: true, slug: true } } } }
    }
  });
  response.json({
    articles: articles.map(({ bodyCipher, topics, ...article }) => ({
      ...article,
      body: decrypt(bodyCipher),
      topics: topics.map(({ topic }) => topic)
    }))
  });
}));

platformRoutes.post("/articles", asyncHandler(async (request, response) => {
  const input = z.object({
    title: z.string().trim().min(1).max(240).default("Untitled investigation"),
    section: z.nativeEnum(EditorialSection).default(EditorialSection.NEWS_REPORTING),
    format: z.nativeEnum(ArticleFormat).default(ArticleFormat.ARTICLE),
    publicationId: z.string().uuid().optional(),
    investigationId: z.string().uuid().optional()
  }).parse(request.body);
  if (input.investigationId) await requireInvestigationAccess(request.userId!, input.investigationId);
  if (input.publicationId) {
    await requirePublicationRole(request.userId!, input.publicationId, [MemberRole.OWNER, MemberRole.EDITOR, MemberRole.CONTRIBUTOR]);
  }
  const article = await database.article.create({
    data: {
      ...input,
      slug: `${slugify(input.title)}-${crypto.randomUUID().slice(0, 8)}`,
      authorId: request.userId!
    }
  });
  response.status(201).json({ article: { ...article, body: "" } });
}));

platformRoutes.get("/articles/:id", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({
    where: { id: request.params.id },
    include: {
    references: { include: { source: { select: { id: true, titleCipher: true, type: true, status: true, originalUrlCipher: true } } } },
    topics: { select: { topic: { select: { name: true, slug: true } } } }
    }
  });
  if (!article) throw new HttpError(404, "Article not found");
  if (article.authorId !== request.userId) throw new HttpError(404, "Article not found");
  const publicationMembership = article.publicationId
    ? await database.publicationMember.findUnique({
      where: { publicationId_userId: { publicationId: article.publicationId, userId: request.userId! } },
      select: { role: true }
    })
    : null;
  const sources = await database.source.findMany({
    where: {
      OR: [
        { createdById: request.userId },
        ...(article.investigationId ? [{ investigations: { some: { investigationId: article.investigationId } } }] : [])
      ]
    },
    select: { id: true, titleCipher: true, type: true, status: true },
    orderBy: { createdAt: "desc" }
  });
  const { bodyCipher, references, topics, ...articleFields } = article;
  response.json({
    article: {
      ...articleFields,
      body: decrypt(bodyCipher),
      topics: topics.map(({ topic }) => topic),
      canManagePublication: publicationMembership?.role === MemberRole.OWNER || publicationMembership?.role === MemberRole.EDITOR,
      references: references.map(({ source, ...reference }) => ({
        ...reference,
        source: {
          ...source,
          title: decrypt(source.titleCipher),
          originalUrl: decrypt(source.originalUrlCipher) || null,
          titleCipher: undefined,
          originalUrlCipher: undefined
        }
      })),
      availableSources: sources.map(({ titleCipher, ...source }) => ({ ...source, title: decrypt(titleCipher) }))
    }
  });
}));

platformRoutes.get("/articles/:id/submissions", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id }, select: { id: true, authorId: true } });
  if (!article || article.authorId !== request.userId) throw new HttpError(404, "Article not found");
  const submissions = await database.submission.findMany({
    where: { articleId: article.id },
    include: { comments: { include: { author: { select: { name: true } } }, orderBy: { createdAt: "desc" } } },
    orderBy: { submittedAt: "desc" }
  });
  response.json({ submissions });
}));

platformRoutes.patch("/articles/:id", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id } });
  if (!article || article.authorId !== request.userId) throw new HttpError(404, "Article not found");
  if (article.status !== ArticleStatus.DRAFT && article.status !== ArticleStatus.REVISION_REQUESTED) {
    throw new HttpError(409, "Only drafts or requested revisions can be edited");
  }
  const input = z.object({
    title: z.string().trim().min(1).max(240).optional(),
    subtitle: z.string().max(300).optional(),
    excerpt: z.string().max(500).optional(),
    body: z.string().max(100_000).optional(),
    section: z.nativeEnum(EditorialSection).optional(),
    topics: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
    format: z.nativeEnum(ArticleFormat).optional()
  }).parse(request.body);
  const topics = input.topics?.map((name) => ({ name, slug: slugify(name) }));
  if (topics?.some((topic) => !topic.slug)) throw new HttpError(400, "Each topic must contain letters or numbers");
  const uniqueTopics = topics ? [...new Map(topics.map((topic) => [topic.slug, topic])).values()] : undefined;
  const contentChanged = (
    input.title !== undefined && input.title !== article.title ||
    input.subtitle !== undefined && input.subtitle !== article.subtitle ||
    input.excerpt !== undefined && input.excerpt !== article.excerpt ||
    input.body !== undefined && input.body !== decrypt(article.bodyCipher)
  );
  const updated = await database.$transaction(async (tx) => {
    if (contentChanged && (article.title !== "Untitled investigation" || article.bodyCipher)) {
      await tx.articleVersion.create({
        data: {
          articleId: article.id,
          authorId: request.userId!,
          title: article.title,
          subtitle: article.subtitle,
          excerpt: article.excerpt,
          bodyCipher: article.bodyCipher
        }
      });
    }
    if (uniqueTopics) {
      const topicRecords = await Promise.all(uniqueTopics.map((topic) => tx.topic.upsert({
        where: { slug: topic.slug },
        update: {},
        create: topic,
        select: { id: true }
      })));
      await tx.articleTopic.deleteMany({ where: { articleId: article.id } });
      if (topicRecords.length) {
        await tx.articleTopic.createMany({
          data: topicRecords.map(({ id }) => ({ articleId: article.id, topicId: id }))
        });
      }
    }
    return tx.article.update({
      where: { id: article.id },
      data: {
        title: input.title,
        subtitle: input.subtitle,
        excerpt: input.excerpt,
        section: input.section,
        format: input.format,
        ...(input.body !== undefined ? { bodyCipher: encrypt(input.body) } : {})
      },
      include: { topics: { select: { topic: { select: { name: true, slug: true } } } } }
    });
  });
  response.json({ article: { ...updated, body: decrypt(updated.bodyCipher), topics: updated.topics.map(({ topic }) => topic) } });
}));

platformRoutes.post("/articles/:id/references", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id }, select: { id: true, authorId: true } });
  if (!article || article.authorId !== request.userId) throw new HttpError(404, "Article not found");
  const input = z.object({
    sourceId: z.string().uuid(),
    publicLabel: z.string().max(240).default(""),
    publicNote: z.string().max(1000).default(""),
    publicUrl: z.union([z.string().url().max(2048), z.literal("")]).default("").refine((value) => {
      if (!value) return true;
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    }, "Public source URLs must use HTTPS and contain no credentials")
  }).parse(request.body);
  const source = await database.source.findFirst({
    where: {
      id: input.sourceId,
      OR: [
        { createdById: request.userId },
        { investigations: { some: { investigation: { members: { some: { userId: request.userId } } } } } }
      ]
    },
    select: { id: true }
  });
  if (!source) throw new HttpError(404, "Source not found");
  const reference = await database.articleSource.upsert({
    where: { articleId_sourceId: { articleId: article.id, sourceId: input.sourceId } },
    update: { publicLabel: input.publicLabel, publicNote: input.publicNote, publicUrl: input.publicUrl },
    create: { ...input, articleId: article.id }
  });
  response.status(201).json({ reference });
}));

platformRoutes.post("/articles/:id/submit", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id } });
  if (!article || article.authorId !== request.userId) throw new HttpError(404, "Article not found");
  if (!article.publicationId) throw new HttpError(400, "Choose a publication before submitting");
  if (article.title === "Untitled investigation" || !decrypt(article.bodyCipher).trim()) {
    throw new HttpError(400, "Add a headline and story text before submitting");
  }
  if (article.status !== ArticleStatus.DRAFT && article.status !== ArticleStatus.REVISION_REQUESTED) {
    throw new HttpError(409, "This article cannot be submitted in its current state");
  }
  const input = z.object({ message: z.string().max(2000).default("") }).parse(request.body);
  const submission = await database.$transaction(async (tx) => {
    const created = await tx.submission.create({
      data: { articleId: article.id, publicationId: article.publicationId!, submittedById: request.userId!, message: input.message }
    });
    await tx.article.update({ where: { id: article.id }, data: { status: ArticleStatus.SUBMITTED } });
    return created;
  });
  await notifications.add("submission-created", { submissionId: submission.id, publicationId: article.publicationId });
  response.status(201).json({ submission });
}));

platformRoutes.get("/editorial/submissions", asyncHandler(async (request, response) => {
  const publicationIds = await database.publicationMember.findMany({
    where: { userId: request.userId, role: { in: [MemberRole.OWNER, MemberRole.EDITOR] } },
    select: { publicationId: true }
  });
  const submissions = await database.submission.findMany({
    where: { publicationId: { in: publicationIds.map(({ publicationId }) => publicationId) } },
    include: {
      publication: { select: { name: true } },
      article: { select: { id: true, title: true, subtitle: true, excerpt: true, bodyCipher: true, author: { select: { name: true } } } },
      comments: { include: { author: { select: { name: true } } }, orderBy: { createdAt: "desc" } }
    },
    orderBy: { submittedAt: "desc" }
  });
  response.json({
    submissions: submissions.map(({ article, ...submission }) => ({
      ...submission,
      article: { ...article, body: decrypt(article.bodyCipher), bodyCipher: undefined }
    }))
  });
}));

platformRoutes.patch("/editorial/submissions/:id", asyncHandler(async (request, response) => {
  const input = z.object({
    status: z.enum(["IN_REVIEW", "REVISION_REQUESTED", "APPROVED", "REJECTED"]),
    comment: z.string().max(5000).optional()
  }).parse(request.body);
  const submission = await database.submission.findUnique({ where: { id: request.params.id } });
  if (!submission) throw new HttpError(404, "Submission not found");
  await requirePublicationRole(request.userId!, submission.publicationId, [MemberRole.OWNER, MemberRole.EDITOR]);
  const status = input.status as SubmissionStatus;
  const articleStatus = ({
    IN_REVIEW: ArticleStatus.IN_REVIEW,
    REVISION_REQUESTED: ArticleStatus.REVISION_REQUESTED,
    APPROVED: ArticleStatus.APPROVED,
    REJECTED: ArticleStatus.DRAFT
  } satisfies Record<typeof input.status, ArticleStatus>)[input.status];
  const updated = await database.$transaction(async (tx) => {
    const changed = await tx.submission.update({ where: { id: submission.id }, data: { status } });
    await tx.article.update({ where: { id: submission.articleId }, data: { status: articleStatus } });
    if (input.comment) {
      await tx.reviewComment.create({
        data: { submissionId: submission.id, authorId: request.userId!, content: input.comment }
      });
    }
    return changed;
  });
  await notifications.add("submission-updated", { submissionId: submission.id, status });
  response.json({ submission: updated });
}));

platformRoutes.post("/articles/:id/publish", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id } });
  if (!article || !article.publicationId) throw new HttpError(404, "Article not found");
  await requirePublicationRole(request.userId!, article.publicationId, [MemberRole.OWNER, MemberRole.EDITOR]);
  if (article.status === ArticleStatus.PUBLISHED) {
    response.json({ article: { id: article.id, slug: article.slug, publishedAt: article.publishedAt } });
    return;
  }
  if (article.status !== ArticleStatus.APPROVED) throw new HttpError(409, "An editor must approve this article before publication");
  if (article.title === "Untitled investigation" || !decrypt(article.bodyCipher).trim()) {
    throw new HttpError(400, "Add a headline and story text before publishing");
  }
  const published = await database.$transaction(async (tx) => {
    const updated = await tx.article.update({
      where: { id: article.id },
      data: { status: ArticleStatus.PUBLISHED, publishedAt: new Date() }
    });
    await tx.submission.updateMany({
      where: { articleId: article.id, status: SubmissionStatus.APPROVED },
      data: { status: SubmissionStatus.PUBLISHED }
    });
    await tx.articleVersion.create({
      data: {
        articleId: article.id, authorId: request.userId!, title: article.title,
        subtitle: article.subtitle, excerpt: article.excerpt, bodyCipher: article.bodyCipher
      }
    });
    return updated;
  });
  response.status(200).json({ article: { id: published.id, slug: published.slug, publishedAt: published.publishedAt } });
}));

platformRoutes.post("/articles/:id/unpublish", asyncHandler(async (request, response) => {
  const article = await database.article.findUnique({ where: { id: request.params.id } });
  if (!article || !article.publicationId) throw new HttpError(404, "Article not found");
  await requirePublicationRole(request.userId!, article.publicationId, [MemberRole.OWNER, MemberRole.EDITOR]);
  if (article.status !== ArticleStatus.PUBLISHED) {
    throw new HttpError(409, "Only a published article can be unpublished");
  }
  const archived = await database.article.update({
    where: { id: article.id },
    data: { status: ArticleStatus.ARCHIVED }
  });
  response.json({ article: { id: archived.id, status: archived.status } });
}));

platformRoutes.post("/articles/:id/corrections", asyncHandler(async (request, response) => {
  const input = z.object({
    category: z.enum(["TYPOGRAPHICAL", "FACTUAL", "CLARIFICATION", "UPDATED_INFORMATION", "RETRACTION"]),
    description: z.string().trim().min(10).max(5000),
    revisedBody: z.string().max(100_000).optional()
  }).parse(request.body);
  const article = await database.article.findUnique({ where: { id: request.params.id } });
  if (!article || article.status !== ArticleStatus.PUBLISHED || !article.publicationId) {
    throw new HttpError(404, "Published article not found");
  }
  const owns = article.authorId === request.userId;
  if (!owns) await requirePublicationRole(request.userId!, article.publicationId, [MemberRole.OWNER, MemberRole.EDITOR]);
  const correction = await database.$transaction(async (tx) => {
    if (input.revisedBody !== undefined) {
      await tx.articleVersion.create({
        data: {
          articleId: article.id, authorId: request.userId!, title: article.title,
          subtitle: article.subtitle, excerpt: article.excerpt, bodyCipher: article.bodyCipher
        }
      });
      await tx.article.update({ where: { id: article.id }, data: { bodyCipher: encrypt(input.revisedBody) } });
    }
    return tx.correction.create({
      data: { category: input.category, description: input.description, articleId: article.id, authorId: request.userId! }
    });
  });
  response.status(201).json({ correction });
}));

platformRoutes.get("/authors/:username", asyncHandler(async (request, response) => {
  const author = await database.user.findUnique({
    where: { username: request.params.username },
    select: { name: true, username: true, avatarUrl: true, articles: {
      where: { status: ArticleStatus.PUBLISHED },
      orderBy: { publishedAt: "desc" },
      select: { id: true, title: true, slug: true, subtitle: true, excerpt: true, publishedAt: true, publication: { select: { name: true, slug: true } } }
    } }
  });
  if (!author) throw new HttpError(404, "Author not found");
  response.json({ author });
}));
