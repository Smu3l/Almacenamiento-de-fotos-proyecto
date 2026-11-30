import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, "../../..");

// Workspace scripts run with cwd=apps/api, so also read the monorepo root .env.
// Values already present in the environment always win.
loadEnv();
loadEnv({ path: path.join(projectRoot, ".env") });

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

export const env = {
  nodeEnv,
  isProduction,
  apiPort,
  apiBaseUrl,
  webBaseUrl,
  corsOrigins,
  databaseUrl: requireEnv("DATABASE_URL"),
  auth: {
    secret: requireEnv("BETTER_AUTH_SECRET"),
    url: stripTrailingSlash(read("BETTER_AUTH_URL") ?? apiBaseUrl),
    googleClientId: read("GOOGLE_CLIENT_ID"),
    googleClientSecret: read("GOOGLE_CLIENT_SECRET"),
    trustedOrigins: Array.from(new Set([webBaseUrl, ...corsOrigins])),
  },
} as const;
