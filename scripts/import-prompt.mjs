import path from "node:path";
import pg from "pg";
import { validate } from "../vendor/agent-prompts/scripts/validate.mjs";
const [directory, source, visibility] = process.argv.slice(2);
if (!directory || !source || !["public", "private"].includes(visibility))
  throw Error(
    "Usage: import-prompt <package-directory> <source> <public|private>",
  );
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL is required");
const result = validate(path.resolve(directory));
if (result.status !== "valid")
  throw Error(`Invalid package: ${result.errors.join("; ")}`);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query(
    `INSERT INTO prompts (name, description, body, metadata, source, visibility) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (name) DO UPDATE SET description=excluded.description,body=excluded.body,metadata=excluded.metadata,source=excluded.source,visibility=excluded.visibility,updated_at=now()`,
    [
      result.data.name,
      result.data.description,
      result.body,
      result.data,
      source,
      visibility,
    ],
  );
  console.log(`Imported ${result.data.name} (${visibility})`);
} finally {
  await pool.end();
}
