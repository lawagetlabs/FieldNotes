-- CreateEnum
CREATE TYPE "EditorialSection" AS ENUM ('NEWS_REPORTING', 'INVESTIGATIONS', 'TECHNOLOGY', 'ENGINEERING', 'RESEARCH_ANALYSIS', 'ENVIRONMENT_SOCIETY', 'OPINION_COMMENTARY');

-- CreateEnum
CREATE TYPE "ArticleFormat" AS ENUM ('ARTICLE', 'NEWS_REPORT', 'NEWS_ANALYSIS', 'INVESTIGATION', 'INVESTIGATIVE_SERIES', 'TECHNICAL_EXPLAINER', 'RESEARCH_REPORT', 'OPINION');

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "format" "ArticleFormat" NOT NULL DEFAULT 'ARTICLE',
ADD COLUMN     "section" "EditorialSection" NOT NULL DEFAULT 'NEWS_REPORTING';

-- AlterTable
ALTER TABLE "ArticleSource" ADD COLUMN     "publicUrl" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Topic" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleTopic" (
    "articleId" UUID NOT NULL,
    "topicId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArticleTopic_pkey" PRIMARY KEY ("articleId","topicId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Topic_name_key" ON "Topic"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_slug_key" ON "Topic"("slug");

-- CreateIndex
CREATE INDEX "ArticleTopic_topicId_articleId_idx" ON "ArticleTopic"("topicId", "articleId");

-- CreateIndex
CREATE INDEX "Article_section_format_status_publishedAt_idx" ON "Article"("section", "format", "status", "publishedAt");

-- AddForeignKey
ALTER TABLE "ArticleTopic" ADD CONSTRAINT "ArticleTopic_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleTopic" ADD CONSTRAINT "ArticleTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
