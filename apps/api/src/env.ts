import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, "../../..");

// Workspace scripts run with cwd=apps/api, so also read the monorepo root .env.
// Values already present in the environment always win.
loadEnv();
loadEnv({ path: path.join(projectRoot, ".env"), override: true });

function read(name: string): string | null {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : null;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function requireEnv(name: string): string {
  const value = read(name);
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const nodeEnv = read("NODE_ENV") ?? "development";
const isProduction = nodeEnv === "production";
const apiPort = Number.parseInt(read("API_PORT") ?? "3001", 10) || 3001;
const webBaseUrl = stripTrailingSlash(
  read("WEB_BASE_URL") ?? "http://localhost:5173",
);
const apiBaseUrl = stripTrailingSlash(
  read("API_BASE_URL") ?? `http://localhost:${apiPort}`,
);
const corsOrigins = (read("CORS_ORIGIN") ?? webBaseUrl)
  .split(",")
  .map((origin) => stripTrailingSlash(origin.trim()))
  .filter((origin) => origin.length > 0);

const s3Endpoint = stripTrailingSlash(
  read("S3_ENDPOINT") ?? "http://localhost:9000",
);
const s3ForcePathStyle =
  (read("S3_FORCE_PATH_STYLE") ?? "true").toLowerCase() !== "false";

export const env = {
  nodeEnv,
  isProduction,
  apiPort,
  apiBaseUrl,
  webBaseUrl,
  corsOrigins,
  databaseUrl: requireEnv("DATABASE_URL"),
  storage: {
    endpoint: s3Endpoint,
    region: read("S3_REGION") ?? "us-east-1",
    accessKeyId: requireEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: requireEnv("S3_SECRET_ACCESS_KEY"),
    bucket: requireEnv("S3_BUCKET"),
    forcePathStyle: s3ForcePathStyle,
    maxFileSizeBytes: Number.parseInt(
      read("UPLOAD_MAX_FILE_SIZE_BYTES") ?? "10737418240",
      10,
    ),
    uploadConcurrency: Number.parseInt(read("UPLOAD_CONCURRENCY") ?? "4", 10) || 4,
    thumbSmSize: Number.parseInt(read("THUMB_SM_SIZE") ?? "400", 10) || 400,
    thumbMdSize: Number.parseInt(read("THUMB_MD_SIZE") ?? "1200", 10) || 1200,
  },
  auth: {
    secret: requireEnv("BETTER_AUTH_SECRET"),
    url: stripTrailingSlash(read("BETTER_AUTH_URL") ?? apiBaseUrl),
    googleClientId: read("GOOGLE_CLIENT_ID"),
    googleClientSecret: read("GOOGLE_CLIENT_SECRET"),
    trustedOrigins: Array.from(new Set([webBaseUrl, ...corsOrigins])),
  },
} as const;
