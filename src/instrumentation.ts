export async function register() {
  if (
    process.env.NEXT_RUNTIME === "edge" ||
    !process.env.HUB_VECTOR_PROVIDER ||
    process.env.HUB_VECTOR_PROVIDER === "none"
  )
    return;
  if (process.env.HUB_WORKFLOW_PRIVATE_LISTENER !== "1")
    throw new Error(
      "Workflow search requires the private listener; start using the bundled serve command",
    );
  const [
    { createWorld },
    { setWorld },
    { getPool },
    { dispatchPendingIndexJobs },
  ] = await Promise.all([
    import("@workflow/world-postgres"),
    import("workflow/runtime"),
    import("./lib/db"),
    import("./lib/workflow-dispatch"),
  ]);
  const world = createWorld({
    pool: getPool(),
    jobPrefix: "hub_workflow_",
    queueConcurrency: 5,
    jobLockStaleSeconds: 30,
  });
  setWorld(world);
  await world.start();
  let running = false;
  const reconcile = async () => {
    if (running) return;
    running = true;
    try {
      await dispatchPendingIndexJobs();
    } catch {
      console.error("Search workflow reconciliation unavailable; retrying");
    } finally {
      running = false;
    }
  };
  void reconcile();
  setInterval(() => void reconcile(), 5000).unref();
}
