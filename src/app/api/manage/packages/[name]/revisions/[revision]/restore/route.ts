import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { authorizeMutation } from "@/lib/request";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ name: string; revision: string }> },
) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  const { name, revision } = await params;
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      revision,
    )
  )
    return new Response("Not found", { status: 404 });
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query(
      "SELECT name FROM prompts WHERE name=$1 FOR UPDATE",
      [name],
    );
    if (!locked.rowCount) {
      await client.query("ROLLBACK");
      return new Response("Not found", { status: 404 });
    }
    const changed = await client.query(
      `UPDATE prompts SET description=r.description,body=r.body,metadata=r.metadata,source=r.source,visibility=r.visibility,archived_at=NULL,updated_at=now()
      FROM prompt_revisions r WHERE prompts.name=$1 AND r.prompt_name=prompts.name AND r.id=$2 RETURNING prompts.name`,
      [name, revision],
    );
    if (!changed.rowCount) {
      await client.query("ROLLBACK");
      return new Response("Not found", { status: 404 });
    }
    await client.query("DELETE FROM prompt_files WHERE prompt_name=$1", [name]);
    await client.query(
      "INSERT INTO prompt_files(prompt_name,path,content,object_key) SELECT $1,path,content,object_key FROM prompt_revision_files WHERE revision_id=$2",
      [name, revision],
    );
    const restoredId = randomUUID();
    await client.query(
      `INSERT INTO prompt_revisions(id,prompt_name,description,body,metadata,source,visibility)
      SELECT $1,prompt_name,description,body,metadata,source,visibility FROM prompt_revisions WHERE id=$2`,
      [restoredId, revision],
    );
    await client.query(
      "INSERT INTO prompt_revision_files(revision_id,path,content,object_key) SELECT $1,path,content,object_key FROM prompt_revision_files WHERE revision_id=$2",
      [restoredId, revision],
    );
    await client.query("COMMIT");
    return new Response(null, { status: 204 });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
