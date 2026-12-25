import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

config({ path: resolve(__dirname, "../../../../.env") });
config();

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ALLOW_PUBLIC_SIGNUP: z.union([z.literal(""), z.enum(["true", "false"])]).optional(),
  ALLOW_PASSWORD_SIGNUP: z.union([z.literal(""), z.enum(["true", "false"])]).optional(),
  API_PORT: z.coerce.number().int().positive().default(Number(process.env.PORT || 4000)),
  APP_URL: z.string().url().default("http://localhost:3000"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  MIGRATION_DATABASE_URL: z.union([z.literal(""), z.string().url()]).optional(),
  DATABASE_DIRECT_URL: z.union([z.literal(""), z.string().url()]).optional(),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  JWT_SECRET: z.string().default(""),
  SESSION_SECRET: z.string().default(""),
  ENCRYPTION_KEY: z.string().min(1),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z.string().url().optional().default("http://localhost:4000/api/v1/auth/google/callback"),
  STORAGE_CONNECTION_STRING: z.string().optional().default(""),
  STORAGE_CONTAINER: z.string().default("private-sources"),
  S3_ENDPOINT: z.union([z.literal(""), z.string().url()]).default(""),
  S3_REGION: z.string().default(""),
  S3_BUCKET: z.string().default(""),
  S3_ACCESS_KEY: z.string().default(""),
  S3_SECRET_KEY: z.string().default(""),
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  UPLOAD_DIR: z.string().default("./uploads"),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().default(""),
  SMTP_PASSWORD: z.string().default(""),
  SMTP_FROM: z.string().default(""),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(20 * 1024 * 1024)
}).superRefine((value, context) => {
  if ((value.SESSION_SECRET || value.JWT_SECRET).length < 32) {
    context.addIssue({ code: "custom", path: ["SESSION_SECRET"], message: "Set SESSION_SECRET or JWT_SECRET to at least 32 characters" });
  }
  const accessKey = value.S3_ACCESS_KEY || value.S3_ACCESS_KEY_ID;
  const secretKey = value.S3_SECRET_KEY || value.S3_SECRET_ACCESS_KEY;
  const s3Configuration = [
    value.S3_ENDPOINT,
    value.S3_REGION,
    value.S3_BUCKET,
    accessKey,
    secretKey
  ];
  if (s3Configuration.some(Boolean) && s3Configuration.some((item) => !item)) {
    context.addIssue({ code: "custom", path: ["S3_ENDPOINT"], message: "All S3 storage settings must be configured together" });
  }
  if (value.STORAGE_CONNECTION_STRING && s3Configuration.some(Boolean)) {
    context.addIssue({ code: "custom", path: ["S3_ENDPOINT"], message: "Configure either Azure Blob or S3-compatible storage, not both" });
  }
});

const parsed = environmentSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
}

export const env = parsed.data;
