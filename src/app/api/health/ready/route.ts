import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { getPool } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { requiredEnv } from "@/lib/config";
export async function GET() {
  try {
    const readinessQuery = { text: "SELECT 1", query_timeout: 1500 };
    await getPool().query(readinessQuery);
    await getSettings(1500);
    if ((process.env.HUB_STORAGE ?? "volume") === "volume")
      await access(requiredEnv("HUB_STORAGE_ROOT"), constants.W_OK);
    else if (process.env.HUB_STORAGE === "s3") {
      const client = new S3Client({
        region: process.env.HUB_S3_REGION ?? "us-east-1",
        endpoint: process.env.HUB_S3_ENDPOINT || undefined,
        forcePathStyle: process.env.HUB_S3_FORCE_PATH_STYLE === "true",
      });
      try {
        await client.send(
          new HeadBucketCommand({ Bucket: requiredEnv("HUB_S3_BUCKET") }),
          { abortSignal: AbortSignal.timeout(1500) },
        );
      } finally {
        client.destroy();
      }
    } else throw new Error("Unknown storage");
    return new Response("ready", { headers: { "cache-control": "no-store" } });
  } catch {
    return new Response("not ready", {
      status: 503,
      headers: { "cache-control": "no-store" },
    });
  }
}
