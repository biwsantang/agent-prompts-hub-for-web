import { createHash } from "node:crypto";
import { start } from "workflow/api";
import { indexPrompt } from "../workflows/search-index";
import { getPool } from "./db";
import { vectorConfig } from "./vector-provider";

/** Outbox reconciliation closes the gap between a catalog commit and SDK start(). */
export async function dispatchPendingIndexJobs() {
  const config = vectorConfig();
  if (!config) return;
  const { rows } = await getPool().query<{
    prompt_name: string;
    generation: string;
  }>(
    `SELECT prompt_name,generation::text FROM search_index_jobs j
     WHERE (indexed_generation IS DISTINCT FROM generation OR index_key IS DISTINCT FROM $1
       OR EXISTS (SELECT 1 FROM search_index_vectors v WHERE v.prompt_name=j.prompt_name AND v.index_key=$1 AND v.vector_id IS DISTINCT FROM j.indexed_id)) AND (last_error IS NULL OR updated_at < now() - interval '30 seconds') ORDER BY updated_at LIMIT 100`,
    [config.key],
  );
  for (const row of rows) {
    const token = `hub-index-${createHash("sha256").update(`${config.key}\0${row.prompt_name}\0${row.generation}`).digest("hex")}`;
    try {
      await start(indexPrompt, [row.prompt_name, row.generation], {
        experimental_hook: { token },
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === "HookConflictError"))
        console.error(
          "Could not schedule search indexing; reconciliation will retry",
        );
    }
  }
}
