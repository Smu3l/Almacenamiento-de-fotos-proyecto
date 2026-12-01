import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { files, folders, users } from "../db/schema.js";
import { db, pool } from "../db/client.js";
import { env } from "../env.js";
import {
  attachSession,
  readAuth,
  requireSession,
  type AppEnv,
} from "../auth/middleware.js";
import { putObject, storageKey } from "../storage/s3.js";
import { processImage } from "../workers/imageProcessor.js";
import { processVideo } from "../workers/videoProcessor.js";
import crypto from "node:crypto";

const folderIdSchema = z.string().uuid().nullable().optional();

function detectCategory(mime: string, name: string): string {
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  if (
    m === "application/pdf" ||
    m.startsWith("text/") ||
    m.includes("word") ||
    m.includes("excel") ||
    m.includes("powerpoint") ||
    m.includes("officedocument") ||
    m.includes("opendocument")
  ) {
    return "document";
  }
  if (
    m.includes("zip") ||
    m.includes("rar") ||
    m.includes("7z") ||
    m.includes("tar") ||
    m.includes("gzip") ||
    m.includes("compressed")
  ) {
    return "archive";
  }

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["zip", "rar", "7z", "tar", "gz", "tgz", "bz2"].includes(ext)) {
    return "archive";
  }
  if (
    ["pdf", "txt", "md", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "json", "xml", "csv", "rtf"].includes(
      ext,
    )
  ) {
    return "document";
  }
  return "other";
}

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.use("*", attachSession, requireSession);

uploadRoutes.post("/", async (c) => {
  const { user } = readAuth(c);

  const body = await c.req.parseBody({ all: true });
  const folderIdRaw = body.folderId;
  const folderIdParsed = folderIdSchema.safeParse(
    typeof folderIdRaw === "string" && folderIdRaw.length > 0 ? folderIdRaw : null,
  );
  if (!folderIdParsed.success) {
    return c.json({ error: { code: "INVALID_FOLDER_ID" } }, 400);
  }
  const folderId = folderIdParsed.data ?? null;

  if (folderId) {
    const [ownerFolder] = await db
      .select({ id: folders.id })
      .from(folders)
      .where(and(eq(folders.id, folderId), eq(folders.userId, user.id)))
      .limit(1);
    if (!ownerFolder) {
      return c.json({ error: { code: "FOLDER_NOT_FOUND" } }, 404);
    }
  }

  const fileEntries = body.file;
  const fileList = Array.isArray(fileEntries)
    ? fileEntries
    : fileEntries
      ? [fileEntries]
      : [];

  if (fileList.length === 0) {
    return c.json({ error: { code: "NO_FILE" } }, 400);
  }

  const createdFiles: any[] = [];
  let totalBytes = 0;

  for (const entry of fileList) {
    if (!(entry instanceof File)) {
      continue;
    }

    if (entry.size > env.storage.maxFileSizeBytes) {
      return c.json({ error: { code: "FILE_TOO_LARGE" } }, 413);
    }

    const fileId = crypto.randomUUID();
    const safeName = entry.name.replace(/[\\/]/g, "_");
    const key = storageKey(user.id, "originals", fileId, safeName);
    const buffer = Buffer.from(await entry.arrayBuffer());

    await putObject(key, buffer, entry.type || "application/octet-stream", buffer.length);

    const category = detectCategory(entry.type, entry.name);

    const [inserted] = await db
      .insert(files)
      .values({
        id: fileId,
        userId: user.id,
        folderId,
        originalName: entry.name,
        mimeType: entry.type || "application/octet-stream",
        category: category as any,
        sizeBytes: entry.size,
        storageKey: key,
      })
      .returning();

    try {
      if (category === "image") {
        const result = await processImage(user.id, fileId, buffer);
        await db
          .update(files)
          .set({
            width: result.width ?? null,
            height: result.height ?? null,
            exifJson: result.exif ?? null,
            thumbSmKey: result.thumbSmKey ?? null,
            thumbMdKey: result.thumbMdKey ?? null,
          } as any)
          .where(eq(files.id, fileId));
      } else if (category === "video") {
        const result = await processVideo(user.id, fileId, buffer);
        await db
          .update(files)
          .set({
            durationSec: result.durationSec ?? null,
            thumbSmKey: result.thumbSmKey ?? null,
            thumbMdKey: result.thumbMdKey ?? null,
          } as any)
          .where(eq(files.id, fileId));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[upload] media processing failed for ${fileId}: ${message}`);
    }

    const [final] = await db
      .select()
      .from(files)
      .where(eq(files.id, fileId))
      .limit(1);

    createdFiles.push(final ?? inserted);
    totalBytes += entry.size;
  }

  if (totalBytes > 0) {
    await pool.query(
      "UPDATE users SET storage_used_bytes = storage_used_bytes + $1 WHERE id = $2",
      [totalBytes, user.id],
    ).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[upload] storage usage update failed: ${message}`);
    });
  }

  return c.json(
    createdFiles.length === 1
      ? { file: createdFiles[0] }
      : { files: createdFiles },
    201,
  );
});