import type { Context, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import { auth, type AuthSession, type AuthUser } from "./index.js";

export interface AuthVariables {
  user: AuthSession["user"] | null;
  session: AuthSession["session"] | null;
}

export type AppEnv = { Variables: AuthVariables };

export const unauthorizedBody = {
  error: {
    code: "UNAUTHORIZED",
    message: "Se requiere una sesión activa para acceder a este recurso.",
  },
} as const;

/**
 * Resolves the Better Auth session from the request cookies (HttpOnly) and exposes
 * the authenticated `user`/`session` on the Hono context for every handler downstream.
 */
export const attachSession = createMiddleware<AppEnv>(async (c, next) => {
  const currentSession = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (currentSession) {
    c.set("user", currentSession.user);
    c.set("session", currentSession.session);
  } else {
    c.set("user", null);
    c.set("session", null);
  }

  await next();
});

/**
 * Blocks the request with 401 when no valid session was attached by `attachSession`.
 */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  const session = c.get("session");
  const user = c.get("user");

  if (!session || !user) {
    return c.json(unauthorizedBody, 401);
  }

  await next();
};

/** Reads the authenticated session, throwing if a handler was mounted without `requireSession`. */
export function readAuth(c: Context<AppEnv>): {
  user: AuthUser;
  session: AuthSession["session"];
} {
  const user = c.get("user");
  const session = c.get("session");

  if (!user || !session) {
    throw new Error(
      "readAuth() called on a route without attachSession/requireSession middleware",
    );
  }

  return { user, session };
}
