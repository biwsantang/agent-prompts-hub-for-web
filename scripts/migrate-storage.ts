import { getPool } from "../src/lib/db";
import { getObject, putObject } from "../src/lib/storage";
const apply = process.argv.includes("--apply");
const pool = getPool();
let migrated = 0;
try {
  for (const table of ["prompt_files", "prompt_revision_files"] as const) {
    const id = table === "prompt_files" ? "prompt_name" : "revision_id";
    let offset = 0;
    while (true) {
      const result = await pool.query<{
        id: string;
        path: string;
        content: Buffer | null;
        object_key: string | null;
      }>(
        `SELECT ${id} AS id,path,content,object_key FROM ${table} ORDER BY ${id},path LIMIT 100 OFFSET $1`,
        [offset],
      );
      for (const row of result.rows) {
        const content = row.content ?? (await getObject(row.object_key ?? ""));
        if (!apply) {
          migrated++;
          continue;
        }
        const key = await putObject(content);
        const copy = await getObject(key);
        if (!copy.equals(content))
          throw new Error("Storage verification failed");
        const updated = await pool.query(
          `UPDATE ${table} SET content=NULL,object_key=$1 WHERE ${id}=$2 AND path=$3 AND content IS NOT DISTINCT FROM $4 AND object_key IS NOT DISTINCT FROM $5`,
          [key, row.id, row.path, row.content, row.object_key],
        );
        if (updated.rowCount !== 1)
          throw new Error(
            "Source changed during migration; retry after reviewing state",
          );
        migrated++;
      }
      offset += result.rows.length;
      if (result.rows.length < 100) break;
    }
  }
  console.log(
    `${apply ? "Migrated" : "Would migrate"} ${migrated} file references`,
  );
} finally {
  await pool.end();
}
