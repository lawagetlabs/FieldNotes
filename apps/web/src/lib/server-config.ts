export const serverApiBase = process.env.FIELDNOTES_API_INTERNAL_URL
  || process.env.NEXT_PUBLIC_API_URL
  || "http://localhost:4000/api/v1";

const configuredSiteUrl = new URL(process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
if (!["http:", "https:"].includes(configuredSiteUrl.protocol) || configuredSiteUrl.username || configuredSiteUrl.password) {
  throw new Error("SITE_URL must be an HTTP(S) origin without credentials");
}
export const canonicalSiteUrl = configuredSiteUrl.origin;
