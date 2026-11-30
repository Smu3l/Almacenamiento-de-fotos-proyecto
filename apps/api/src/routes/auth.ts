import { Hono } from "hono";
import { auth } from "../auth/index.js";

/**
 * Bridge Better Auth's fetch handler into Hono.
 * Everything under /api/auth (sign-up, sign-in, OAuth callbacks, session, sign-out)
 * is served by Better Auth itself.
 */
export const authRoutes = new Hono();

authRoutes.on(["GET", "POST"], "/*", (c) => auth.handler(c.req.raw));
