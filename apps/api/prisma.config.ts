import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.MIGRATION_DATABASE_URL
      ? env("MIGRATION_DATABASE_URL")
      : process.env.DATABASE_DIRECT_URL
        ? env("DATABASE_DIRECT_URL")
        : env("DATABASE_URL")
  }
});
