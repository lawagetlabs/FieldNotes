import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { env } from "../config/env";

let blobContainer: ContainerClient | undefined;
let s3Storage: S3Client | undefined;

function azureContainer(): ContainerClient | undefined {
  if (!env.STORAGE_CONNECTION_STRING) return undefined;
  blobContainer ??= BlobServiceClient
    .fromConnectionString(env.STORAGE_CONNECTION_STRING)
    .getContainerClient(env.STORAGE_CONTAINER);
  return blobContainer;
}

function s3Client(): S3Client | undefined {
  if (!env.S3_ENDPOINT) return undefined;
  s3Storage ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY || env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_KEY || env.S3_SECRET_ACCESS_KEY
    }
  });
  return s3Storage;
}

export function closeStorageConnections(): void {
  s3Storage?.destroy();
  s3Storage = undefined;
}

export async function storePrivateFile(encrypted: Buffer): Promise<string> {
  const key = randomUUID();
  const s3 = s3Client();
  if (s3) {
    await s3.send(new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: encrypted,
      ContentType: "application/octet-stream"
    }));
    return key;
  }
  const container = azureContainer();
  if (container) {
    await container.createIfNotExists({ access: undefined });
    await container.getBlockBlobClient(key).uploadData(encrypted, {
      blobHTTPHeaders: { blobContentType: "application/octet-stream" }
    });
  } else {
    const directory = resolve(process.cwd(), env.UPLOAD_DIR);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(resolve(directory, key), encrypted, { mode: 0o600, flag: "wx" });
  }
  return key;
}

export async function readPrivateFile(key: string): Promise<Buffer> {
  if (!/^[0-9a-f-]{36}$/i.test(key)) throw new Error("Private storage key is invalid");
  const s3 = s3Client();
  if (s3) {
    const result = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    if (!result.Body) throw new Error("Private storage object has no content");
    return Buffer.from(await result.Body.transformToByteArray());
  }
  const container = azureContainer();
  if (container) {
    const result = await container.getBlockBlobClient(key).downloadToBuffer();
    return result;
  }
  return readFile(resolve(process.cwd(), env.UPLOAD_DIR, key));
}

export async function deletePrivateFile(key: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(key)) throw new Error("Private storage key is invalid");
  const s3 = s3Client();
  if (s3) {
    await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return;
  }
  const container = azureContainer();
  if (container) {
    await container.getBlockBlobClient(key).deleteIfExists();
    return;
  }
  await unlink(resolve(process.cwd(), env.UPLOAD_DIR, key));
}
