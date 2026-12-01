import PQueue from "p-queue";
import sharp from "sharp";
import exifr from "exifr";
import { putObject, storageKey } from "../storage/s3.js";
import { env } from "../env.js";

const queue = new PQueue({ concurrency: 2 });

export interface ImageProcessingResult {
  width?: number;
  height?: number;
  exif?: Record<string, unknown>;
  thumbSmKey?: string;
  thumbMdKey?: string;
}

export async function processImage(
  userId: string,
  fileId: string,
  buffer: Buffer,
): Promise<ImageProcessingResult> {
  return queue.add(async () => {
    const metadata = await sharp(buffer).metadata();

    let exif: Record<string, unknown> | undefined;
    try {
      const parsed = await exifr.parse(buffer, {
        tiff: true,
        exif: true,
        gps: true,
        icc: true,
      });
      if (parsed && typeof parsed === "object") {
        exif = parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore EXIF parse failures; upload must still succeed.
    }

    const smSize = env.storage.thumbSmSize;
    const mdSize = env.storage.thumbMdSize;

    const smBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: smSize, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const mdBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: mdSize, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    const smKey = storageKey(userId, "thumbs", fileId, "sm.webp");
    const mdKey = storageKey(userId, "thumbs", fileId, "md.webp");

    await putObject(smKey, smBuffer, "image/webp", smBuffer.length);
    await putObject(mdKey, mdBuffer, "image/webp", mdBuffer.length);

    return {
      width: metadata.width,
      height: metadata.height,
      exif,
      thumbSmKey: smKey,
      thumbMdKey: mdKey,
    };
  }) as Promise<ImageProcessingResult>;
}