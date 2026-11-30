import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { jwt } from "better-auth/plugins";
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
    disabledPaths: ["/token"],
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: "/login",
        consentPage: "/consent",
        resource: new URL(
          "/api/mcp",
          requiredEnv("BETTER_AUTH_URL"),
        ).toString(),
        scopes: ["mcp:read", "offline_access"],
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
    ],
    emailAndPassword: { enabled: true, disableSignUp: true },
  });
}
