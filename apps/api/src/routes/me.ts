import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  attachSession,
  readAuth,
  requireSession,
  type AppEnv,
} from "../auth/middleware.js";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";

const DEFAULT_STORAGE_QUOTA_BYTES = 10_737_418_240;

export const meRoutes = new Hono<AppEnv>();

meRoutes.use("*", attachSession, requireSession);

/**
 * GET /api/me
 * Returns the authenticated user plus the storage figures kept by AetherVault.
 */
meRoutes.get("/", async (c) => {
  const { user, session } = readAuth(c);

  const [profile] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      emailVerified: users.emailVerified,
      storageUsedBytes: users.storageUsedBytes,
      storageQuotaBytes: users.storageQuotaBytes,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  return c.json({
    user: {
      id: profile?.id ?? user.id,
      email: profile?.email ?? user.email,
      name: profile?.name ?? user.name,
      image: profile?.avatarUrl ?? user.image ?? null,
      emailVerified: profile?.emailVerified ?? user.emailVerified,
      storageUsedBytes: profile?.storageUsedBytes ?? 0,
      storageQuotaBytes:
        profile?.storageQuotaBytes ?? DEFAULT_STORAGE_QUOTA_BYTES,
      createdAt: (profile?.createdAt ?? new Date(user.createdAt)).toISOString(),
    },
    session: {
      id: session.id,
      expiresAt: new Date(session.expiresAt).toISOString(),
    },
  });
});
