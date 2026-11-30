import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { link, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { requiredEnv } from "../config";
import { readBoundedStream } from "../bounded-stream";
const maxObjectBytes = 5 * 1024 * 1024;
const hash = (content: Uint8Array) =>
  createHash("sha256").update(content).digest("hex");
function config() {
  const kind = process.env.HUB_STORAGE ?? "volume";
  if (kind !== "volume" && kind !== "s3")
    throw new Error("HUB_STORAGE must be volume or s3");
  return kind;
}
function location(key: string) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Invalid object key");
  return path.join(requiredEnv("HUB_STORAGE_ROOT"), key.slice(0, 2), key);
}
function client() {
  return new S3Client({
    region: process.env.HUB_S3_REGION ?? "us-east-1",
    endpoint: process.env.HUB_S3_ENDPOINT || undefined,
    forcePathStyle: process.env.HUB_S3_FORCE_PATH_STYLE === "true",
  });
}
export async function getObject(key: string): Promise<Buffer> {
  const match = /^(?:(volume|s3):)?([a-f0-9]{64})$/.exec(key);
  if (!match) throw new Error("Invalid object key");
  const backend = match[1] ?? "volume";
  const checksum = match[2];
  let content: Buffer;
  if (backend === "volume")
    content = await readBoundedStream(
      createReadStream(location(checksum)),
      maxObjectBytes,
      "Stored object exceeds size limit",
    );
  else {
    const result = await client().send(
      new GetObjectCommand({
        Bucket: requiredEnv("HUB_S3_BUCKET"),
        Key: `objects/${checksum}`,
      }),
    );
    if (!result.Body) throw new Error("Missing S3 object body");
    if (
      result.ContentLength !== undefined &&
      result.ContentLength > maxObjectBytes
    )
      throw new Error("Stored object exceeds size limit");
    content = await readBoundedStream(
      result.Body.transformToWebStream(),
      maxObjectBytes,
      "Stored object exceeds size limit",
    );
  }
  if (hash(content) !== checksum)
    throw new Error("Stored object checksum mismatch");
  return content;
}
export async function putObject(content: Buffer): Promise<string> {
  const key = hash(content);
  const backend = config();
  if (backend === "volume") {
    const target = location(key);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, content, { flag: "wx", mode: 0o600 });
      try {
        await link(temporary, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        await getObject(`${backend}:${key}`);
      }
    } finally {
      await unlink(temporary).catch(() => {});
    }
  } else {
    try {
      await client().send(
        new PutObjectCommand({
          Bucket: requiredEnv("HUB_S3_BUCKET"),
          Key: `objects/${key}`,
          Body: content,
          IfNoneMatch: "*",
        }),
      );
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        .$metadata?.httpStatusCode;
      if (status !== 412) throw error;
      await getObject(`${backend}:${key}`);
    }
  }
  return `${backend}:${key}`;
}
