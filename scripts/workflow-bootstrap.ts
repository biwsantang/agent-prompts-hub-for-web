import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { makeWorkerUtils } from "graphile-worker";
import { getPool } from "../src/lib/db";

// Serialize bootstrap across deployments, including Graphile schema initialization.
const pool = getPool();
const lock = await pool.connect();
try {
  await lock.query(
    "SELECT pg_advisory_lock(hashtext('hub-workflow-bootstrap'))",
  );
  const migrationsFolder = join(
    dirname(fileURLToPath(import.meta.resolve("@workflow/world-postgres"))),
    "..",
    "src",
    "drizzle",
    "migrations",
  );
  await migrate(drizzle(pool), {
    migrationsFolder,
    migrationsTable: "workflow_migrations",
    migrationsSchema: "workflow_drizzle",
  });
  const worker = await makeWorkerUtils({ pgPool: pool });
  try {
    await worker.migrate();
  } finally {
    await worker.release();
  }
  console.log("Workflow PostgreSQL schema ready");
} finally {
  await lock.query(
    "SELECT pg_advisory_unlock(hashtext('hub-workflow-bootstrap'))",
  );
  lock.release();
  await pool.end();
}
