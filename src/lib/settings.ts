import { getPool } from "./db";

type Effective<T> = {
  value: T;
  source: "environment" | "database" | "default";
  locked: boolean;
  ceiling?: number;
};
export type Settings = {
  assistantEnabled: Effective<boolean>;
  assistantModel: Effective<string>;
  githubImportEnabled: Effective<boolean>;
  maxPackageBytes: Effective<number>;
  maxTokenTtlSeconds: Effective<number>;
};
function booleanEnv(name: string): boolean | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`${name} must be true or false`);
}
function effective<T>(
  env: T | undefined,
  stored: T | null | undefined,
  fallback: T,
): Effective<T> {
  if (env !== undefined)
    return { value: env, source: "environment", locked: true };
  if (stored !== null && stored !== undefined)
    return { value: stored, source: "database", locked: false };
  return { value: fallback, source: "default", locked: false };
}
function ceilingSetting(
  name: string,
  stored: number | null | undefined,
  fallback: number,
): Effective<number> {
  const raw = process.env[name];
  if (
    raw !== undefined &&
    (!/^[1-9][0-9]*$/.test(raw) ||
      !Number.isSafeInteger(Number(raw)) ||
      Number(raw) > fallback)
  )
    throw new Error(
      `${name} must be a positive integer no greater than ${fallback}`,
    );
  const ceiling = raw === undefined ? fallback : Number(raw);
  const value = Math.min(stored ?? fallback, ceiling);
  const source =
    raw !== undefined && ceiling <= (stored ?? fallback)
      ? "environment"
      : stored != null
        ? "database"
        : "default";
  return { value, source, locked: false, ceiling };
}
export async function getSettings(queryTimeout?: number): Promise<Settings> {
  const query = {
    text: "SELECT assistant_enabled,assistant_model,github_import_enabled,max_package_bytes,max_token_ttl_seconds FROM admin_settings WHERE singleton=true",
    query_timeout: queryTimeout,
  };
  const result = await getPool().query<{
    assistant_enabled: boolean | null;
    assistant_model: string | null;
    github_import_enabled: boolean | null;
    max_package_bytes: number | null;
    max_token_ttl_seconds: number | null;
  }>(query);
  const row = result.rows[0];
  const envModel = process.env.HUB_AI_MODEL;
  if (envModel !== undefined && (!envModel.trim() || envModel.length > 128))
    throw new Error("HUB_AI_MODEL must be nonempty and at most 128 characters");
  return {
    assistantEnabled: effective(
      booleanEnv("HUB_ASSISTANT_ENABLED"),
      row?.assistant_enabled,
      false,
    ),
    assistantModel: effective(envModel, row?.assistant_model, ""),
    maxPackageBytes: ceilingSetting(
      "HUB_MAX_PACKAGE_BYTES",
      row?.max_package_bytes,
      5 * 1024 * 1024,
    ),
    maxTokenTtlSeconds: ceilingSetting(
      "HUB_MAX_TOKEN_TTL_SECONDS",
      row?.max_token_ttl_seconds,
      31536000,
    ),
    githubImportEnabled: effective(
      booleanEnv("HUB_GITHUB_IMPORT_ENABLED"),
      row?.github_import_enabled,
      true,
    ),
  };
}
