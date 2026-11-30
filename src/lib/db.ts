import pg from "pg";
import { requiredEnv } from "./config";
const globalPool = globalThis as typeof globalThis & { hubPool?: pg.Pool };
export function getPool(): pg.Pool {
  if (!globalPool.hubPool)
    globalPool.hubPool = new pg.Pool({
      connectionString: requiredEnv("DATABASE_URL"),
    });
  return globalPool.hubPool;
}
