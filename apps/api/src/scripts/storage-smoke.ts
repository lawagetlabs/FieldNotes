import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { env } from "../config/env";
import { encrypt } from "../config/encryption";
import { closeStorageConnections, deletePrivateFile, readPrivateFile, storePrivateFile } from "../services/storage";

async function run(): Promise<void> {
  if (!env.S3_ENDPOINT) throw new Error("S3_ENDPOINT is required; refusing to test local or Azure storage instead");
  const expected = Buffer.from(encrypt(`fieldnotes-storage-smoke:${randomUUID()}`), "utf8");
  let key: string | undefined;
  try {
    key = await storePrivateFile(expected);
    const actual = await readPrivateFile(key);
    assert.deepEqual(actual, expected, "Stored object bytes did not match the uploaded bytes");
    console.log("S3-compatible storage put/get verification passed.");
  } finally {
    try {
      if (key) await deletePrivateFile(key);
    } finally {
      closeStorageConnections();
    }
  }
}

void run().catch((error: unknown) => {
  console.error("S3-compatible storage smoke test failed:", error);
  process.exitCode = 1;
});
