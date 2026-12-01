import { z } from "zod";
import {
  and,
  eq,
  isNull,
  isNotNull,
  lt,
  or,
  desc,
  asc,
} from "drizzle-orm";
import { Hono } from "hono";
import { files, folders } from "../db/schema.js";
import { db } from "../db/client.js";
import {
  attachSession,
  readAuth,
  requireSession,
  type AppEnv,
} from "../auth/middleware.js";
import { getObject } from "../storage/s3.js";
import { Readable } from "node:stream";

const listQuerySchema = z.object({
  folderId: z.string().optional(),
  category: z
    .enum(["image", "video", "audio", "document", "archive", "other", "all"])
    .optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  sort: z.enum(["created_desc", "created_asc"]).optional(),
  trashed: z.coerce.boolean().optional(),
});

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
  ).toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    if (typeof parsed?.createdAt !== "string" || typeof parsed?.id !== "string") {
      return null;
    }
    return { createdAt: new Date(parsed.createdAt), id: parsed.id };
  } catch {
    return null;
  }
}

export const fileRoutes = new Hono<AppEnv>();

fileRoutes.use("*", attachSession, requireSession);

fileRoutes.get("/", async (c) => {
  const { user } = readAuth(c);
  const parsed = listQuerySchema.safeParse({
    folderId: c.req.query("folderId"),
    category: c.req.query("category"),
    cursor: c.req.query("cursor"),
    limit: c.req.query("limit"),
    sort: c.req.query("sort"),
  });

  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_QUERY", issues: parsed.error.issues } }, 400);
  }

  const { folderId, category, cursor, limit = 50, sort = "created_desc", trashed } =
    parsed.data;

  const cursorData = cursor ? decodeCursor(cursor) : null;
  if (cursor && !cursorData) {
    return c.json({ error: { code: "INVALID_CURSOR" } }, 400);
  }

  const conditions = [eq(files.userId, user.id)];

  if (trashed) {
    conditions.push(isNotNull(files.deletedAt));
  } else {
    conditions.push(isNull(files.deletedAt));
  }

  if (!folderId || folderId === "root" || folderId === "null") {
    conditions.push(isNull(files.folderId));
  } else {
    conditions.push(eq(files.folderId, folderId));
  }

  if (category && category !== "all") {
    conditions.push(eq(files.category, category));
  }

  if (cursorData && sort === "created_desc") {
    conditions.push(
      or(
        lt(files.createdAt, cursorData.createdAt),
        and(
          eq(files.createdAt, cursorData.createdAt),
          lt(files.id, cursorData.id),
        ),
      )!,
    );
  }

  const orderClause =
    sort === "created_asc"
      ? [asc(files.createdAt), asc(files.id)]
      : [desc(files.createdAt), desc(files.id)];

  const rows = await db
    .select()
    .from(files)
    .where(and(...conditions))
    .orderBy(...orderClause)
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

  return c.json({ files: page, nextCursor });
});

fileRoutes.get("/:id/thumbnail", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");
  const size = c.req.query("size") === "md" ? "md" : "sm";

  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .limit(1);

  if (!file) return c.json({ error: { code: "NOT_FOUND" } }, 404);

  const key = size === "md" ? file.thumbMdKey : file.thumbSmKey;
  if (!key) return c.json({ error: { code: "NO_THUMBNAIL" } }, 404);

  const result = await getObject(key);
  const body = result.Body;
  if (!body) return c.json({ error: { code: "EMPTY" } }, 404);

  const stream = body instanceof Readable ? Readable.toWeb(body) : (body as any);

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": result.ContentType ?? "image/webp",
      "Content-Length": result.ContentLength?.toString() ?? "",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});

fileRoutes.get("/:id/download", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");

  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .limit(1);

  if (!file) return c.json({ error: { code: "NOT_FOUND" } }, 404);

  const result = await getObject(file.storageKey);
  const body = result.Body;
  if (!body) return c.json({ error: { code: "EMPTY" } }, 404);

  const stream = body instanceof Readable ? Readable.toWeb(body) : (body as any);

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": (result.ContentLength ?? file.sizeBytes).toString(),
      "Content-Disposition": `attachment; filename="${file.originalName.replace(
        /"/g,
        "",
      )}"`,
    },
  });
});

fileRoutes.get("/:id/content", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");
  const range = c.req.header("range");

  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .limit(1);

  if (!file) return c.json({ error: { code: "NOT_FOUND" } }, 404);

  const result = await getObject(file.storageKey, range ?? undefined);
  const body = result.Body;
  if (!body) return c.json({ error: { code: "EMPTY" } }, 404);

  const stream = body instanceof Readable ? Readable.toWeb(body) : (body as any);

  const status = range ? 206 : 200;
  const headers: Record<string, string> = {
    "Content-Type": file.mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (result.ContentLength !== undefined) {
    headers["Content-Length"] = result.ContentLength.toString();
  }
  if (result.ContentRange) {
    headers["Content-Range"] = result.ContentRange;
  }

  return new Response(stream, { status, headers });
});

const updateFileSchema = z.object({
  originalName: z.string().trim().min(1).max(1024).optional(),
  folderId: z.string().uuid().nullable().optional(),
});

fileRoutes.patch("/:id", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = updateFileSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_INPUT", issues: parsed.error.issues } }, 400);
  }

  const [existing] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  }

  if (parsed.data.folderId) {
    const [folder] = await db
      .select({ id: folders.id })
      .from(folders)
      .where(and(eq(folders.id, parsed.data.folderId), eq(folders.userId, user.id)))
      .limit(1);
    if (!folder) {
      return c.json({ error: { code: "FOLDER_NOT_FOUND" } }, 404);
    }
  }

  const update: Record<string, unknown> = {};
  if (parsed.data.originalName !== undefined) update.originalName = parsed.data.originalName;
  if (parsed.data.folderId !== undefined) update.folderId = parsed.data.folderId;

  const [updated] = await db
    .update(files)
    .set(update as any)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .returning();

  return c.json({ file: updated });
});

fileRoutes.delete("/:id", async (c) => {
  const { user } = readAuth(c);
  const id = c.req.param("id");
  const permanent = c.req.query("permanent") === "true";

  const [existing] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  }

  if (permanent) {
    // Delete underlying objects (best effort).
    try {
      const { deleteObject } = await import("../storage/s3.js");
      if (existing.storageKey) await deleteObject(existing.storageKey);
      if (existing.thumbSmKey) await deleteObject(existing.thumbSmKey);
      if (existing.thumbMdKey) await deleteObject(existing.thumbMdKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[files] object delete failed for ${id}: ${message}`);
    }
    await db.delete(files).where(and(eq(files.id, id), eq(files.userId, user.id)));
  } else {
    await db
      .update(files)
      .set({ deletedAt: new Date() } as any)
      .where(and(eq(files.id, id), eq(files.userId, user.id)));
  }

  // Update storage usage on permanent delete.
  if (permanent) {
    try {
      const { pool } = await import("../db/client.js");
      await pool.query(
        "UPDATE users SET storage_used_bytes = GREATEST(storage_used_bytes - $1, 0) WHERE id = $2",
        [existing.sizeBytes, user.id],
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[files] storage usage update failed: ${message}`);
    }
  }

  return c.json({ success: true });
});

