import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ffmpeg from "fluent-ffmpeg";
import { putObject, storageKey } from "../storage/s3.js";

const execFileAsync = promisify(execFile);

let ffmpegAvailable = false;
try {
  await execFileAsync("ffmpeg", ["-version"]);
  ffmpegAvailable = true;
} catch {
  ffmpegAvailable = false;
}

export interface VideoProcessingResult {
  durationSec?: number;
  thumbSmKey?: string;
  thumbMdKey?: string;
}

export async function processVideo(
  userId: string,
  fileId: string,
  buffer: Buffer,
): Promise<VideoProcessingResult> {
  if (!ffmpegAvailable) {
    return {};
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aethervault-video-"));
  const inputPath = path.join(dir, "input");
  const posterPath = path.join(dir, "poster.jpg");

  await fs.writeFile(inputPath, buffer);

  let durationSec: number | undefined;
  let posterBuffer: Buffer | undefined;

  try {
    const metadata: any = await new Promise((resolve, reject) => {
      (ffmpeg as any).ffprobe(inputPath, (err: Error | null, data: any) => {
        if (err) reject(err);
        else resolve(data);
      });
    });

    const rawDuration = metadata?.format?.duration;
    if (typeof rawDuration === "number" && Number.isFinite(rawDuration)) {
      durationSec = Math.round(rawDuration);
    }

    await new Promise<void>((resolve, reject) => {
      (ffmpeg as any)(inputPath)
        .screenshots({
          timestamps: ["1"],
          filename: "poster.jpg",
          folder: dir,
          size: "640x?",
        })
        .on("end", () => resolve())
        .on("error", (err: Error) => reject(err));
    });

    try {
      posterBuffer = await fs.readFile(posterPath);
    } catch {
      posterBuffer = undefined;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[video] processing failed for ${fileId}: ${message}`);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }

  const result: VideoProcessingResult = {};
  if (durationSec !== undefined) result.durationSec = durationSec;

  if (posterBuffer) {
    const posterKey = storageKey(userId, "posters", fileId, "poster.jpg");
    await putObject(posterKey, posterBuffer, "image/jpeg", posterBuffer.length);
    result.thumbSmKey = posterKey;
    result.thumbMdKey = posterKey;
  }

  return result;
}