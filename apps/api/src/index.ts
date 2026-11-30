import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { env } from "./env.js";
import { authRoutes } from "./routes/auth.js";
import { meRoutes } from "./routes/me.js";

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

serve({ fetch: app.fetch, port: env.apiPort }, (info) => {
  console.log(`AetherVault API listening on http://localhost:${info.port}`);
});
