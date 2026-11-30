import { betterAuth } from "better-auth";
import pg from "pg";
const {
  DATABASE_URL,
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  HUB_ADMIN_EMAIL,
  HUB_ADMIN_PASSWORD,
} = process.env;
if (
  !DATABASE_URL ||
  !BETTER_AUTH_SECRET ||
  !BETTER_AUTH_URL ||
  !HUB_ADMIN_EMAIL ||
  !HUB_ADMIN_PASSWORD
)
  throw new Error(
    "DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, HUB_ADMIN_EMAIL and HUB_ADMIN_PASSWORD are required",
  );
if (HUB_ADMIN_PASSWORD.length < 12)
  throw new Error("Password must be at least 12 characters");
const pool = new pg.Pool({ connectionString: DATABASE_URL });
try {
  const { rows } = await pool.query(
    'SELECT count(*)::int AS count FROM "user"',
  );
  if (rows[0].count !== 0)
    throw new Error("Bootstrap is only available before any users exist");
  const auth = betterAuth({
    database: pool,
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    emailAndPassword: { enabled: true },
  });
  await auth.api.signUpEmail({
    body: {
      email: HUB_ADMIN_EMAIL,
      password: HUB_ADMIN_PASSWORD,
      name: "Administrator",
    },
  });
  console.log("Administrator created");
} finally {
  await pool.end();
}
