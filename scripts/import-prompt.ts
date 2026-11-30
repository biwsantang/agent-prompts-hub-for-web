import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { getPool } from "../src/lib/db";
import { savePackage } from "../src/lib/package/store";
import type { PackageFile } from "../src/lib/package/validate";
const [input, source, visibility = "private", ...extra] = process.argv.slice(2);
if (!input || !source || visibility !== "private" || extra.length)
  throw new Error(
    "Usage: pnpm exec tsx scripts/import-prompt.ts <package-directory> <source> [private]",
  );
const directory = path.resolve(input);
const files: PackageFile[] = [];
let bytes = 0;
async function collect(relative = "") {
  const target = path.join(directory, relative);
  for (const name of await readdir(target)) {
    if (name.startsWith(".")) continue;
    const filePath = path.posix.join(relative, name);
    const absolute = path.join(directory, filePath);
    const stat = await lstat(absolute);
    if (stat.isSymbolicLink())
      throw new Error(`Symlinks are not supported: ${filePath}`);
    if (stat.isDirectory()) await collect(filePath);
    else if (stat.isFile()) {
      bytes += stat.size;
      if (bytes > 5 * 1024 * 1024 || files.length >= 256)
        throw new Error("Package exceeds limits");
      files.push({ path: filePath, content: await readFile(absolute) });
    } else throw new Error(`Unsupported file: ${filePath}`);
  }
}
try {
  await collect();
  await savePackage(path.basename(directory), source, visibility, files);
  console.log(`Imported ${path.basename(directory)} (${visibility})`);
} finally {
  await getPool().end();
}
