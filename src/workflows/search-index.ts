/** Workflow SDK owns execution and retries; the catalog row is the transactional outbox. */
export async function indexPrompt(promptName: string, generation: string) {
  "use workflow";
  await indexPromptStep(promptName, generation);
}

async function indexPromptStep(promptName: string, generation: string) {
  "use step";
  const { createVectorIndex, vectorConfig } = await import(
    "../lib/vector-provider"
  );
  const { processIndexJob } = await import("../lib/search-reconcile");
  const { getPool } = await import("../lib/db");
  const config = vectorConfig();
  if (!config) return;
  let index: Awaited<ReturnType<typeof createVectorIndex>> | undefined;
  try {
    index = await createVectorIndex();
    await index.initialize(config.dimension);
    await processIndexJob(index, promptName);
  } catch (error) {
    // Initialization can fail before reconciliation has a chance to record an error.
    await getPool().query(
      `UPDATE search_index_jobs SET attempts=attempts+1,last_error='Indexing failed',updated_at=now() WHERE prompt_name=$1 AND generation=$2::bigint AND last_error IS NULL`,
      [promptName, generation],
    );
    throw error;
  } finally {
    await index?.close();
  }
}
