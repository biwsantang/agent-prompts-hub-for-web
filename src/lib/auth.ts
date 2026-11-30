import { betterAuth } from "better-auth";
import { getPool } from "./db";
import { requiredEnv } from "./config";
export function getAuth() {
  const secret = requiredEnv("BETTER_AUTH_SECRET");
  if (secret.length < 32)
    throw new Error("BETTER_AUTH_SECRET must have at least 32 characters");
  return betterAuth({
    database: getPool(),
    secret,
    baseURL: requiredEnv("BETTER_AUTH_URL"),
    emailAndPassword: { enabled: true, disableSignUp: true },
  });
}
