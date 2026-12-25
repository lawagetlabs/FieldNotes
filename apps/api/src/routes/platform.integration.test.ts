import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import express from "express";
import test from "node:test";

const testDatabaseUrl = process.env.AUTH_TEST_DATABASE_URL;

test("workspace CRUD, publication ownership transfer, publishing, and public visibility", {
  skip: !testDatabaseUrl
}, async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = testDatabaseUrl!;
  process.env.REDIS_URL ||= "redis://localhost:6379";
  process.env.GOOGLE_REDIRECT_URI ||= "http://localhost:4000/api/v1/auth/google/callback";
  process.env.SESSION_SECRET ||= "integration-test-session-secret-long-enough";
  process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");

  const [{ database }, { issueSession }, { platformRoutes }, { investigationRoutes }, { notifications }, { ArticleStatus, MemberRole, SubmissionStatus }] = await Promise.all([
    import("../config/database"),
    import("../middleware/authenticate"),
    import("./platform.routes"),
    import("./investigation.routes"),
    import("../config/queue"),
    import("../generated/prisma/client")
  ]);
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.post("/__test/session/:userId", async (request, response, next) => {
    try {
      await issueSession(request.params.userId, response);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });
  app.use("/api/v1/investigations", investigationRoutes);
  app.use("/api/v1", platformRoutes);
  const server = app.listen(0);
  const fixture = randomUUID().replaceAll("-", "");
  const ownerEmail = `owner-${fixture}@example.invalid`;
  const editorEmail = `editor-${fixture}@example.invalid`;
  let ownerId = "";
  let editorId = "";
  let publicationId = "";

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const origin = `http://127.0.0.1:${address.port}`;
    const request = (path: string, method: string, body?: object, cookie?: string) => fetch(`${origin}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const owner = await database.user.create({
      data: {
        email: ownerEmail,
        username: `owner_${fixture.slice(0, 20)}`,
        name: "Flow Test Owner",
        emailVerified: true
      }
    });
    ownerId = owner.id;
    const editor = await database.user.create({
      data: {
        email: editorEmail,
        username: `editor_${fixture.slice(0, 20)}`,
        name: "Flow Test Editor",
        emailVerified: true
      }
    });
    editorId = editor.id;
    const publication = await database.publication.create({
      data: {
        name: `Flow Test ${fixture.slice(0, 6)}`,
        slug: `flow-test-${fixture}`,
        createdById: owner.id,
        members: { create: { userId: owner.id, role: MemberRole.OWNER } }
      }
    });
    publicationId = publication.id;
    const ownerSessionResponse = await request(`/__test/session/${owner.id}`, "POST");
    const ownerCookie = ownerSessionResponse.headers.get("set-cookie")?.split(";")[0];
    assert.equal(ownerSessionResponse.status, 204);
    assert.ok(ownerCookie);
    const editorSessionResponse = await request(`/__test/session/${editor.id}`, "POST");
    const editorCookie = editorSessionResponse.headers.get("set-cookie")?.split(";")[0];
    assert.ok(editorCookie);

    const investigationResponse = await request("/api/v1/investigations", "POST", {
      title: "Record request follow-up",
      description: "Track the source work."
    }, ownerCookie);
    assert.equal(investigationResponse.status, 201);
    const { investigation } = await investigationResponse.json() as { investigation: { id: string } };
    const noteResponse = await request(`/api/v1/investigations/${investigation.id}/notes`, "POST", {
      title: "Initial note",
      content: "Check the response log."
    }, ownerCookie);
    assert.equal(noteResponse.status, 201);
    const { note } = await noteResponse.json() as { note: { id: string } };
    const updateNote = await request(`/api/v1/investigations/${investigation.id}/notes/${note.id}`, "PATCH", {
      title: "Updated note",
      content: "Verify the final response."
    }, ownerCookie);
    assert.equal(updateNote.status, 200);
    const otherUserCanRead = await request(`/api/v1/investigations/${investigation.id}`, "GET", undefined, editorCookie);
    assert.equal(otherUserCanRead.status, 404);
    const deleteNote = await request(`/api/v1/investigations/${investigation.id}/notes/${note.id}`, "DELETE", undefined, ownerCookie);
    assert.equal(deleteNote.status, 204);
    const deleteInvestigation = await request(`/api/v1/investigations/${investigation.id}`, "DELETE", undefined, ownerCookie);
    assert.equal(deleteInvestigation.status, 204);
    assert.equal((await request(`/api/v1/investigations/${investigation.id}`, "GET", undefined, ownerCookie)).status, 404);

    const articleResponse = await request("/api/v1/articles", "POST", {
      title: "Public record test",
      publicationId: publication.id
    }, ownerCookie);
    assert.equal(articleResponse.status, 201);
    const { article } = await articleResponse.json() as { article: { id: string; slug: string } };
    const updateArticle = await request(`/api/v1/articles/${article.id}`, "PATCH", {
      title: "Published record test",
      subtitle: "A traceable result",
      excerpt: "A test of draft visibility and publishing.",
      body: "Evidence and context.",
      topics: ["Open Records"]
    }, ownerCookie);
    assert.equal(updateArticle.status, 200);
    const draftFeed = await request(`/api/v1/public/articles?publication=${publication.slug}`, "GET");
    assert.equal((await draftFeed.json() as { pagination: { total: number } }).pagination.total, 0);
    const prematurePublish = await request(`/api/v1/articles/${article.id}/publish`, "POST", {}, ownerCookie);
    assert.equal(prematurePublish.status, 409);
    await database.$transaction([
      database.article.update({ where: { id: article.id }, data: { status: ArticleStatus.APPROVED } }),
      database.submission.create({
        data: {
          articleId: article.id,
          publicationId: publication.id,
          submittedById: owner.id,
          status: SubmissionStatus.APPROVED
        }
      })
    ]);
    const publishedResponse = await request(`/api/v1/articles/${article.id}/publish`, "POST", {}, ownerCookie);
    assert.equal(publishedResponse.status, 200);
    assert.equal((await database.submission.findFirstOrThrow({ where: { articleId: article.id } })).status, SubmissionStatus.PUBLISHED);
    const publishedFeed = await request(`/api/v1/public/articles?publication=${publication.slug}`, "GET");
    const publicResult = await publishedFeed.json() as { articles: { slug: string; author: { name: string } }[]; pagination: { total: number } };
    assert.equal(publicResult.pagination.total, 1);
    assert.equal(publicResult.articles[0].slug, article.slug);
    assert.equal(publicResult.articles[0].author.name, "Flow Test Owner");
    const publicArticle = await request(`/api/v1/public/articles/${publication.slug}/${article.slug}`, "GET");
    assert.equal(publicArticle.status, 200);
    const topic = await request("/api/v1/public/topics/open-records", "GET");
    assert.equal(topic.status, 200);
    const publishedTopics = await topic.json() as { topic: { slug: string } };
    assert.equal(publishedTopics.topic.slug, "open-records");

    const addEditor = await request(`/api/v1/publications/${publication.id}/members`, "POST", {
      email: editorEmail,
      role: "EDITOR"
    }, ownerCookie);
    assert.equal(addEditor.status, 201);
    const transfer = await request(`/api/v1/publications/${publication.id}/transfer`, "POST", {
      userId: editor.id
    }, ownerCookie);
    assert.equal(transfer.status, 204);
    const transferred = await database.publication.findUniqueOrThrow({ where: { id: publication.id } });
    assert.equal(transferred.createdById, editor.id);

    const unpublish = await request(`/api/v1/articles/${article.id}/unpublish`, "POST", {}, editorCookie);
    assert.equal(unpublish.status, 200);
    const hiddenFeed = await request(`/api/v1/public/articles?publication=${publication.slug}`, "GET");
    assert.equal((await hiddenFeed.json() as { pagination: { total: number } }).pagination.total, 0);
  } finally {
    if (publicationId) await database.publication.deleteMany({ where: { id: publicationId } });
    if (ownerId) await database.user.deleteMany({ where: { id: ownerId } });
    if (editorId) await database.user.deleteMany({ where: { id: editorId } });
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await notifications.close();
    await database.$disconnect();
  }
});
