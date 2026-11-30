import { betterAuth } from "better-auth";
import { getPool } from "./db";
import { requiredEnv } from "./config";
export function getAuth() {
  return betterAuth({
    database: getPool(),
    secret: requiredEnv("BETTER_AUTH_SECRET"),
    baseURL: requiredEnv("BETTER_AUTH_URL"),
    emailAndPassword: { enabled: true, disableSignUp: true },
  });
}
