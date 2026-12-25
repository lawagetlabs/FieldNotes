import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "./env";

const key = Buffer.from(env.ENCRYPTION_KEY, "base64");

if (key.byteLength !== 32) {
  throw new Error("ENCRYPTION_KEY must be a base64-encoded 32-byte key");
}

export function encrypt(plaintext: string): string {
  if (!plaintext) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64")).join(".");
}

export function decrypt(encoded: string): string {
  if (!encoded) return "";
  const [ivValue, tagValue, ciphertextValue] = encoded.split(".");
  if (!ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Encrypted content has an invalid format");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64")),
    decipher.final()
  ]).toString("utf8");
}
