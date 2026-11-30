import { readFileSync } from "node:fs";
import { Signer } from "@aws-sdk/rds-signer";
import type { PoolConfig } from "pg";
import { parseIntoClientConfig } from "pg-connection-string";

/** Builds a fresh RDS token for every new physical connection, not every query. */
export function databaseConfig(
  env: Record<string, string | undefined> = process.env,
): PoolConfig {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const mode = env.HUB_DATABASE_AUTH ?? "password";
  if (mode === "password") return { connectionString };
  if (mode !== "aws-iam")
    throw new Error("HUB_DATABASE_AUTH must be password or aws-iam");
  const url = new URL(connectionString);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    !url.username ||
    url.password
  )
    throw new Error(
      "IAM DATABASE_URL must have a PostgreSQL hostname and username and no password",
    );
  if (
    [
      "ssl",
      "sslmode",
      "sslcert",
      "sslkey",
      "sslrootcert",
      "sslnegotiation",
    ].some((name) => url.searchParams.has(name))
  )
    throw new Error(
      "Configure IAM TLS with HUB_DATABASE_CA_FILE, not DATABASE_URL SSL parameters",
    );
  const region = env.AWS_REGION || env.AWS_DEFAULT_REGION;
  const caFile = env.HUB_DATABASE_CA_FILE;
  if (!region || !caFile)
    throw new Error(
      "AWS_REGION and HUB_DATABASE_CA_FILE are required for IAM database authentication",
    );
  const username = decodeURIComponent(url.username);
  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid DATABASE_URL port");
  const signer = new Signer({ region, hostname: url.hostname, port, username });
  return {
    ...parseIntoClientConfig(connectionString),
    ssl: { ca: readFileSync(caFile, "utf8"), rejectUnauthorized: true },
    password: () => signer.getAuthToken(),
  };
}
