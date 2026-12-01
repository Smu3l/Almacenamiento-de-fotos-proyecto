import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { env } from "./env.js";
import { authRoutes } from "./routes/auth.js";
import { meRoutes } from "./routes/me.js";
import { folderRoutes } from "./routes/folders.js";
import { fileRoutes } from "./routes/files.js";
import { uploadRoutes } from "./routes/upload.js";
import { ensureBucket } from "./storage/s3.js";

const app = new Hono();

app.use(logger());
app.use(
  "*",
  cors({
    origin: [...env.corsOrigins],
    credentials: true,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    maxAge: 600,
  }),
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.route("/api/auth", authRoutes);
app.route("/api/me", meRoutes);
app.route("/api/folders", folderRoutes);
app.route("/api/files", fileRoutes);
app.route("/api/upload", uploadRoutes);

async function start() {
  await ensureBucket();
  serve({ fetch: app.fetch, port: env.apiPort }, (info) => {
    console.log(`AetherVault API listening on http://localhost:${info.port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start API:", error);
  process.exit(1);
});
