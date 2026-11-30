import { hashPassword } from "better-auth/crypto";
import pg from "pg";
const { DATABASE_URL, HUB_ADMIN_EMAIL, HUB_ADMIN_PASSWORD } = process.env;
if (
  !DATABASE_URL ||
  !HUB_ADMIN_EMAIL ||
  !HUB_ADMIN_PASSWORD ||
  HUB_ADMIN_PASSWORD.length < 12
)
  throw new Error(
    "Set DATABASE_URL, HUB_ADMIN_EMAIL and HUB_ADMIN_PASSWORD (at least 12 characters)",
  );
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const client = await pool.connect();
try {
  const hash = await hashPassword(HUB_ADMIN_PASSWORD);
  await client.query("BEGIN");
  const result = await client.query(
    'UPDATE account SET password=$1,"updatedAt"=now() WHERE "providerId"=$2 AND "userId"=(SELECT id FROM "user" WHERE email=$3) RETURNING "userId"',
    [hash, "credential", HUB_ADMIN_EMAIL],
  );
  if (result.rowCount !== 1)
    throw new Error("Expected exactly one credential account");
  await client.query('DELETE FROM session WHERE "userId"=$1', [
    result.rows[0].userId,
  ]);
  await client.query("COMMIT");
  console.log("Password updated and existing sessions revoked");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
