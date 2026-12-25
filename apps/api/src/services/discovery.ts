import { ArticleFormat, ArticleStatus, EditorialSection } from "../generated/prisma/client";
import type { Prisma } from "../generated/prisma/client";

export type DiscoveryFilters = {
  q?: string;
  section?: EditorialSection;
  format?: ArticleFormat;
  topic?: string;
  publication?: string;
  author?: string;
  since?: "7d" | "30d" | "365d";
};

export function buildPublicArticleWhere(filters: DiscoveryFilters): Prisma.ArticleWhereInput {
  return {
    status: ArticleStatus.PUBLISHED,
    publicationId: { not: null },
    ...(filters.section ? { section: filters.section } : {}),
    ...(filters.format ? { format: filters.format } : {}),
    ...(filters.topic ? { topics: { some: { topic: { slug: filters.topic } } } } : {}),
    ...(filters.publication ? { publication: { slug: filters.publication } } : {}),
    ...(filters.author ? { author: { username: filters.author } } : {}),
    ...(filters.since ? { publishedAt: { gte: new Date(Date.now() - Number.parseInt(filters.since, 10) * 24 * 60 * 60 * 1000) } } : {}),
    ...(filters.q ? {
      OR: [
        { title: { contains: filters.q, mode: "insensitive" } },
        { subtitle: { contains: filters.q, mode: "insensitive" } },
        { excerpt: { contains: filters.q, mode: "insensitive" } }
      ]
    } : {})
  };
}
