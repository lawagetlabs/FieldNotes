import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

export function createDatabase(connectionString: string, max = env.DATABASE_POOL_MAX): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });
}

export const database = createDatabase(env.DATABASE_URL);
