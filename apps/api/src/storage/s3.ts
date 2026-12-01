import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  type GetObjectCommandInput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3Client } from "@aws-sdk/client-s3";
import { env } from "../env.js";

export const s3Bucket = env.storage.bucket;

export const s3 = new S3Client({
  endpoint: env.storage.endpoint,
  region: env.storage.region,
  credentials: {
    accessKeyId: env.storage.accessKeyId,
    secretAccessKey: env.storage.secretAccessKey,
  },
  forcePathStyle: env.storage.forcePathStyle,
});

export async function ensureBucket(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: s3Bucket }));
    return;
  } catch {
    // Fall through to creation attempt.
  }

  try {
    await s3.send(new CreateBucketCommand({ Bucket: s3Bucket }));
  } catch (error) {
    // Bucket may already exist (race) or be owned; ignore benign errors.
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists|BucketAlreadyOwnedByYou|BucketAlreadyExists/i.test(message)) {
      console.warn(`[storage] could not ensure bucket ${s3Bucket}: ${message}`);
    }
  }
}

export function userPrefix(userId: string): string {
  return `users/${userId}/`;
}

export function storageKey(userId: string, ...parts: string[]): string {
  const safeParts = parts.map((part) => part.replace(/^\/+|\/+$/g, ""));
  return `users/${userId}/${safeParts.filter(Boolean).join("/")}`;
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array | ReadableStream | string,
  contentType?: string,
  contentLength?: number,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: s3Bucket,
      Key: key,
      Body: body as any,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
  );
}

export async function deleteObject(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: s3Bucket, Key: key }));
}

export async function getObject(key: string, range?: string) {
  const input: GetObjectCommandInput = { Bucket: s3Bucket, Key: key };
  if (range) input.Range = range;
  return s3.send(new GetObjectCommand(input));
}

export async function presignedDownloadUrl(
  key: string,
  fileName?: string,
  expiresInSeconds = 300,
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: s3Bucket,
      Key: key,
      ResponseContentDisposition: fileName
        ? `attachment; filename="${fileName.replace(/"/g, "")}"`
        : undefined,
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function presignedViewUrl(key: string, expiresInSeconds = 300): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: s3Bucket, Key: key }), {
    expiresIn: expiresInSeconds,
  });
}