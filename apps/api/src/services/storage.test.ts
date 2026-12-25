import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

test("S3-compatible storage writes, reads, and deletes objects through a private endpoint", async () => {
  const objects = new Map<string, Buffer>();
  const bucket = "fieldnotes-test";
  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? "/", `http://${request.headers.host}`).pathname;
    const key = path.slice(`/${bucket}/`.length);
    if (request.method === "PUT") {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      objects.set(key, Buffer.concat(chunks));
      response.writeHead(200, { etag: '"test-etag"' }).end();
      return;
    }
    if (request.method === "GET") {
      const content = objects.get(key);
      if (!content) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { "content-type": "application/octet-stream", "content-length": content.byteLength }).end(content);
      return;
    }
    if (request.method === "DELETE") {
      objects.delete(key);
      response.writeHead(204).end();
      return;
    }
    response.writeHead(405).end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  process.env.S3_ENDPOINT = `http://127.0.0.1:${address.port}`;
  process.env.S3_REGION = "auto";
  process.env.S3_BUCKET = bucket;
  process.env.S3_ACCESS_KEY = "test-access-key";
  process.env.S3_SECRET_KEY = "test-secret-key";
  process.env.S3_FORCE_PATH_STYLE = "true";
  let closeStorageConnections = () => {};

  try {
    const storage = await import("./storage");
    closeStorageConnections = storage.closeStorageConnections;
    const encrypted = Buffer.from("application-encrypted-test-bytes");
    const key = await storage.storePrivateFile(encrypted);

    assert.deepEqual(await storage.readPrivateFile(key), encrypted);
    await storage.deletePrivateFile(key);
    assert.equal(objects.size, 0);
  } finally {
    closeStorageConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    delete process.env.S3_ENDPOINT;
    delete process.env.S3_REGION;
    delete process.env.S3_BUCKET;
    delete process.env.S3_ACCESS_KEY;
    delete process.env.S3_SECRET_KEY;
    delete process.env.S3_FORCE_PATH_STYLE;
  }
});
