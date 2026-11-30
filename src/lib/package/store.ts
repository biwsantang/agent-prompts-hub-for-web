import { randomUUID } from "node:crypto";
import { getPool } from "../db";
import { getSettings } from "../settings";
import { getObject, putObject } from "../storage";
import { validatePackage, type PackageFile } from "./validate";
export async function savePackage(
  name: string,
  source: string,
  visibility: "public" | "private",
  files: PackageFile[],
  receipt?: { actor: Buffer; key: string; request: Buffer },
) {
  if (visibility !== "private")
    throw new Error("Only private packages are supported");
  if (!source.trim() || source.length > 500)
    throw new Error("Source must be between 1 and 500 characters");
  const { maxPackageBytes } = await getSettings();
  if (
    files.reduce((sum, file) => sum + file.content.length, 0) >
    maxPackageBytes.value
  )
    throw new Error("Package exceeds configured size limit");
  const result = await validatePackage(name, files);
  const stored: Array<{ path: string; key: string }> = [];
  for (const file of files)
    stored.push({ path: file.path, key: await putObject(file.content) });
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    if (receipt) {
      const lock = `${receipt.actor.toString("hex")}:${receipt.key}`;
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [lock],
      );
      const prior = await client.query<{
        request_digest: Buffer;
        package_name: string;
        revision_id: string;
      }>(
        "SELECT request_digest,package_name,revision_id FROM import_receipts WHERE actor_digest=$1 AND idempotency_key=$2",
        [receipt.actor, receipt.key],
      );
      if (prior.rowCount) {
        if (!prior.rows[0].request_digest.equals(receipt.request))
          throw new Error("Idempotency key already used for different content");
        await client.query("COMMIT");
        return {
          name: prior.rows[0].package_name,
          revisionId: prior.rows[0].revision_id,
          replayed: true,
        };
      }
    }
    await client.query(
      `INSERT INTO prompts(name,description,body,metadata,source,visibility) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(name) DO UPDATE SET description=excluded.description,body=excluded.body,metadata=excluded.metadata,source=excluded.source,visibility=excluded.visibility,archived_at=NULL,updated_at=now()`,
      [
        result.data.name,
        result.data.description,
        result.body,
        result.data,
        source,
        visibility,
      ],
    );
    await client.query("DELETE FROM prompt_files WHERE prompt_name=$1", [name]);
    for (const file of stored)
      await client.query(
        "INSERT INTO prompt_files(prompt_name,path,object_key) VALUES ($1,$2,$3)",
        [name, file.path, file.key],
      );
    const revisionId = randomUUID();
    await client.query(
      `INSERT INTO prompt_revisions(id,prompt_name,description,body,metadata,source,visibility)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        revisionId,
        name,
        result.data.description,
        result.body,
        result.data,
        source,
        visibility,
      ],
    );
    for (const file of stored)
      await client.query(
        "INSERT INTO prompt_revision_files(revision_id,path,object_key) VALUES ($1,$2,$3)",
        [revisionId, file.path, file.key],
      );
    if (receipt)
      await client.query(
        "INSERT INTO import_receipts(actor_digest,idempotency_key,request_digest,package_name,revision_id) VALUES ($1,$2,$3,$4,$5)",
        [receipt.actor, receipt.key, receipt.request, name, revisionId],
      );
    await client.query("COMMIT");
    return { name, revisionId, replayed: false };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function packageFiles(name: string, mode: "public" | "private") {
  const result = await getPool().query<{
    path: string;
    content: Buffer | null;
    object_key: string | null;
  }>(
    `SELECT f.path,f.content,f.object_key FROM prompt_files f JOIN prompts p ON p.name=f.prompt_name WHERE p.name=$1 AND p.archived_at IS NULL AND ($2='private' OR p.visibility='public') ORDER BY f.path`,
    [name, mode],
  );
  return Promise.all(
    result.rows.map(async (row) => ({
      path: row.path,
      content: row.content ?? (await getObject(row.object_key ?? "")),
    })),
  );
}
