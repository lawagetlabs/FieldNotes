import { randomBytes } from "node:crypto";
import { access, readFile, writeFile } from "node:fs/promises";

try {
  await access(".env");
  console.log("A .env file already exists; it was left unchanged.");
} catch {
  const template = await readFile(".env.example", "utf8");
  const configured = template
    .replace("replace-with-a-random-secret-of-at-least-32-characters", randomBytes(48).toString("base64url"))
    .replace("replace-with-32-byte-base64-key", randomBytes(32).toString("base64"));
  await writeFile(".env", configured, { mode: 0o600, flag: "wx" });
  console.log("Created a private local .env with fresh signing and encryption keys.");
}
