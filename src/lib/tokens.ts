import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getPool } from "./db";
import { getSettings } from "./settings";
export type ClientScope = "packages:read" | "packages:import";
const digest = (token: string) => createHash("sha256").update(token).digest();
export async function createClientToken(
  name: string,
  scopes: ClientScope[],
  expiresAt: Date,
  importPrefix?: string,
) {
  if (
    !name.trim() ||
    name.length > 100 ||
    !scopes.length ||
    scopes.some((s) => s !== "packages:read" && s !== "packages:import") ||
    !Number.isFinite(expiresAt.getTime()) ||
    expiresAt <= new Date() ||
    (importPrefix !== undefined &&
      !/^[a-z0-9]+(?:-[a-z0-9]+)*-?$/.test(importPrefix))
  )
    throw new Error("Invalid token settings");
  const { maxTokenTtlSeconds } = await getSettings();
  if (expiresAt.getTime() - Date.now() > maxTokenTtlSeconds.value * 1000)
    throw new Error("Token expiry exceeds configured lifetime");
  const token = `aph_${randomBytes(32).toString("base64url")}`;
  const id = randomUUID();
  await getPool().query(
    "INSERT INTO client_tokens(id,name,digest,scopes,expires_at,import_prefix) VALUES ($1,$2,$3,$4,$5,$6)",
    [id, name, digest(token), scopes, expiresAt, importPrefix ?? null],
  );
  return { id, token };
}
export async function checkClientToken(
  request: Request,
  scope: ClientScope,
  packageName?: string,
) {
  const value = request.headers.get("authorization");
  if (!value || !/^Bearer aph_[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const result = await getPool().query(
    "SELECT 1 FROM client_tokens WHERE digest=$1 AND revoked_at IS NULL AND expires_at>now() AND $2=ANY(scopes) AND ($3::text IS NULL OR import_prefix IS NULL OR left($3,length(import_prefix))=import_prefix)",
    [digest(value.slice(7)), scope, packageName ?? null],
  );
  return !!result.rowCount;
}
