import { createRequire } from "node:module";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { config } from "dotenv";

config({ path: resolve(process.cwd(), "../../../.env") });
config({ path: resolve(process.cwd(), "../../.env") });
config();

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");
const result = spawnSync(process.execPath, [prismaCli, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
