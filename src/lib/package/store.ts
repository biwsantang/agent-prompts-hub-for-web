import { randomUUID } from "node:crypto";
import { getPool } from "../db";
import { validatePackage, type PackageFile } from "./validate";
export async function savePackage(
  name: string,
  source: string,
  visibility: "public" | "private",
  files: PackageFile[],
) {
  if (!source.trim() || source.length > 500)
    throw new Error("Source must be between 1 and 500 characters");
  const result = await validatePackage(name, files);
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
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
    for (const file of files)
      await client.query(
        "INSERT INTO prompt_files(prompt_name,path,content) VALUES ($1,$2,$3)",
        [name, file.path, file.content],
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
    for (const file of files)
      await client.query(
        "INSERT INTO prompt_revision_files(revision_id,path,content) VALUES ($1,$2,$3)",
        [revisionId, file.path, file.content],
      );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function packageFiles(name: string, mode: "public" | "private") {
  const result = await getPool().query<{ path: string; content: Buffer }>(
    `SELECT f.path,f.content FROM prompt_files f JOIN prompts p ON p.name=f.prompt_name WHERE p.name=$1 AND p.archived_at IS NULL AND ($2='private' OR p.visibility='public') ORDER BY f.path`,
    [name, mode],
  );
  return result.rows;
}
