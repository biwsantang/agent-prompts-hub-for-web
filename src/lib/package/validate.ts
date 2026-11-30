import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { validate } from "../../../vendor/agent-prompts/scripts/validate.mjs";

export const MAX_PACKAGE_BYTES = 5 * 1024 * 1024;
export type PackageFile = { path: string; content: Buffer };
export function checkFiles(files: PackageFile[]) {
  if (!files.length || files.length > 256)
    throw new Error("A package must contain between 1 and 256 files");
  let size = 0;
  const seen = new Set<string>();
  for (const file of files) {
    if (
      !file.path ||
      file.path.length > 240 ||
      file.path.includes("\\") ||
      file.path.startsWith("/") ||
      file.path
        .split("/")
        .some(
          (part) =>
            !part || part === "." || part === ".." || part.startsWith("."),
        ) ||
      [...file.path].some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      )
    )
      throw new Error("Invalid package path");
    const canonical = file.path.normalize("NFC").toLowerCase();
    if (seen.has(canonical)) throw new Error("Duplicate package path");
    seen.add(canonical);
    size += file.content.length;
    if (size > MAX_PACKAGE_BYTES) throw new Error("Package exceeds 5 MiB");
  }
  if (!files.some((file) => file.path === "PROMPT.md"))
    throw new Error("PROMPT.md is required");
}
export async function validatePackage(name: string, files: PackageFile[]) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64)
    throw new Error("Invalid package name");
  checkFiles(files);
  const temp = await mkdtemp(path.join(tmpdir(), "agent-prompts-hub-"));
  try {
    const directory = path.join(temp, name);
    await mkdir(directory);
    for (const file of files) {
      const target = path.join(directory, ...file.path.split("/"));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.content, { flag: "wx" });
    }
    const result = validate(directory);
    if (result.status !== "valid") throw new Error(result.errors.join("; "));
    return result;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
