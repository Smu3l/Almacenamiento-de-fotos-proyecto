import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { folders } from "../db/schema.js";
import { db } from "../db/client.js";
import {
  attachSession,
  readAuth,
  requireSession,
  type AppEnv,
} from "../auth/middleware.js";

const createSchema = z.object({
  name: z.string().trim().min(1).max(255),
  parentId: z.string().uuid().nullable().optional(),
});

const renameSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const folderRoutes = new Hono<AppEnv>();

folderRoutes.use("*", attachSession, requireSession);

folderRoutes.get("/", async (c) => {
  const { user } = readAuth(c);
  const parentId = c.req.query("parentId");

  const conditions = [eq(folders.userId, user.id)];
  if (parentId === undefined || parentId === "" || parentId === "null") {
    conditions.push(isNull(folders.parentId));
  } else {
    conditions.push(eq(folders.parentId, parentId));
  }

  const rows = await db
    .select()
    .from(folders)
    .where(and(...conditions))
    .orderBy(folders.name);

  return c.json({ folders: rows });
});

folderRoutes.post("/", async (c) => {
  const { user } = readAuth(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_INPUT", issues: parsed.error.issues } }, 400);
  }

  const parentId = parsed.data.parentId ?? null;

  // Verify parent ownership if provided.
  if (parentId) {
    const [parent] = await db
      .select({ id: folders.id })
      .from(folders)
      .where(and(eq(folders.id, parentId), eq(folders.userId, user.id)))
      .limit(1);
    if (!parent) {
      return c.json({ error: { code: "PARENT_NOT_FOUND" } }, 404);
    }
  }

  try {
    const [created] = await db
      .insert(folders)
      .values({
        userId: user.id,
        parentId,
        name: parsed.data.name,
      })
      .returning();
    return c.json({ folder: created }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique|duplicate/i.test(message)) {
      return c.json({ error: { code: "NAME_CONFLICT" } }, 409);
    }
    throw error;
  }
});

folderRoutes.patch("/:id", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_INPUT", issues: parsed.error.issues } }, 400);
  }

  const [existing] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, id), eq(folders.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  }

  // Prevent moving a folder into itself or its own descendant (basic guard).
  if (parsed.data.parentId === id) {
    return c.json({ error: { code: "INVALID_MOVE" } }, 400);
  }

  if (parsed.data.parentId) {
    const [parent] = await db
      .select({ id: folders.id })
      .from(folders)
      .where(and(eq(folders.id, parsed.data.parentId), eq(folders.userId, user.id)))
      .limit(1);
    if (!parent) {
      return c.json({ error: { code: "PARENT_NOT_FOUND" } }, 404);
    }
  }

  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.parentId !== undefined) update.parentId = parsed.data.parentId;

  try {
    const [updated] = await db
      .update(folders)
      .set(update as any)
      .where(and(eq(folders.id, id), eq(folders.userId, user.id)))
      .returning();
    return c.json({ folder: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique|duplicate/i.test(message)) {
      return c.json({ error: { code: "NAME_CONFLICT" } }, 409);
    }
    throw error;
  }
});

folderRoutes.delete("/:id", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");

  const [existing] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, id), eq(folders.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  }

  await db
    .delete(folders)
    .where(and(eq(folders.id, id), eq(folders.userId, user.id)));

  return c.json({ success: true });
});