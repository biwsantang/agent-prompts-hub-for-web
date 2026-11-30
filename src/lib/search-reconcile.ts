import { createHash } from "node:crypto";
import { getPool } from "./db";
import { embedText, vectorConfig } from "./vector-provider";
import type { SearchIndex } from "./search-index";

type Job = {
  prompt_name: string;
  generation: string;
  indexed_id: string | null;
  index_key: string | null;
  name: string;
  description: string;
  body: string;
  archived_at: Date | null;
};
function vectorId(name: string, generation: string, key: string) {
  const digest = createHash("sha256")
    .update(`${key}\0${name}\0${generation}`)
    .digest("hex")
    .slice(0, 32);
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20)}`;
}
/** Reconcile one outbox row; only the current prompt generation can be acknowledged. */
export async function processIndexJob(
  index: SearchIndex,
  promptName?: string,
): Promise<boolean> {
  const config = vectorConfig();
  if (!config) throw new Error("Vector search is disabled");
  const { rows } = await getPool().query<Job>(
    `SELECT j.prompt_name,j.generation::text,j.indexed_id,j.index_key,p.name,p.description,p.body,p.archived_at
    FROM search_index_jobs j JOIN prompts p ON p.name=j.prompt_name
    WHERE (j.indexed_generation IS DISTINCT FROM j.generation OR j.index_key IS DISTINCT FROM $1
      OR EXISTS (SELECT 1 FROM search_index_vectors v WHERE v.prompt_name=j.prompt_name AND v.index_key=$1 AND v.vector_id IS DISTINCT FROM j.indexed_id))
      AND ($2::text IS NULL OR j.prompt_name=$2)
    ORDER BY j.updated_at LIMIT 1`,
    [config.key, promptName ?? null],
  );
  const job = rows[0];
  if (!job) return false;
  const id = vectorId(job.name, job.generation, config.key);
  try {
    let vector: number[] | undefined;
    if (!job.archived_at) {
      vector = await embedText(
        `${job.name}\n${job.description}\n${job.body}`.slice(0, 30000),
      );
      await getPool().query(
        "INSERT INTO search_index_vectors(prompt_name,index_key,vector_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [job.name, config.key, id],
      );
    }
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        "SELECT 1 FROM search_index_jobs WHERE prompt_name=$1 AND generation=$2::bigint FOR UPDATE",
        [job.name, job.generation],
      );
      if (!current.rowCount) {
        await client.query("ROLLBACK");
        return true;
      }
      if (vector) {
        await index.upsert({
          id,
          promptName: job.name,
          generation: job.generation,
          vector,
        });
      }
      const stale = await client.query<{ vector_id: string }>(
        "SELECT vector_id FROM search_index_vectors WHERE prompt_name=$1 AND index_key=$2 AND vector_id IS DISTINCT FROM $3",
        [job.name, config.key, job.archived_at ? null : id],
      );
      for (const row of stale.rows) {
        await index.delete(row.vector_id);
        await client.query(
          "DELETE FROM search_index_vectors WHERE index_key=$1 AND vector_id=$2",
          [config.key, row.vector_id],
        );
      }
      await client.query(
        `UPDATE search_index_jobs SET indexed_generation=generation,indexed_id=$3,index_key=$4,last_error=NULL,attempts=0 WHERE prompt_name=$1 AND generation=$2::bigint`,
        [job.name, job.generation, job.archived_at ? null : id, config.key],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return true;
  } catch (error) {
    await getPool().query(
      `UPDATE search_index_jobs SET attempts=attempts+1,last_error='Indexing failed',updated_at=now() WHERE prompt_name=$1 AND generation=$2::bigint`,
      [job.name, job.generation],
    );
    throw error;
  }
}
