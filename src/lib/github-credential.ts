import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { requiredEnv } from "./config";
import { getPool } from "./db";

function key() {
  const secret = requiredEnv("BETTER_AUTH_SECRET");
  if (secret.length < 32)
    throw new Error("BETTER_AUTH_SECRET must have at least 32 characters");
  return Buffer.from(
    hkdfSync("sha256", secret, "agent-prompts-hub", "github-token-v1", 32),
  );
}
export function encryptGithubToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".");
}
export function decryptGithubToken(value: string) {
  const [version, iv, tag, data, extra] = value.split(".");
  if (version !== "v1" || !iv || !tag || !data || extra !== undefined)
    throw new Error("Invalid stored GitHub credential");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
export async function getGithubToken() {
  const { rows } = await getPool().query<{ encrypted_token: string }>(
    "SELECT encrypted_token FROM github_credential WHERE singleton=true",
  );
  return rows[0] ? decryptGithubToken(rows[0].encrypted_token) : undefined;
}
