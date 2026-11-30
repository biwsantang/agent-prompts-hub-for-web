import { getGithubToken } from "../github-credential";
import { createHash } from "node:crypto";
import { MAX_PACKAGE_BYTES, type PackageFile, checkFiles } from "./validate";
import { readBoundedStream } from "../bounded-stream";
const api = "https://api.github.com";
type TreeEntry = {
  path: string;
  type: string;
  mode: string;
  sha: string;
  size?: number;
};
async function github(path: string, token: string | undefined) {
  const response = await fetch(`${api}${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "agent-prompts-hub",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > 8 * 1024 * 1024)
    throw new Error("GitHub response is too large");
  if (!response.body) throw new Error("Empty GitHub response");
  const body = await readBoundedStream(
    response.body,
    8 * 1024 * 1024,
    "GitHub response is too large",
  );
  return JSON.parse(body.toString("utf8"));
}
export async function fetchGithubPackage(
  owner: string,
  repo: string,
  commit: string,
  packagePath: string,
): Promise<{ name: string; source: string; files: PackageFile[] }> {
  if (
    !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) ||
    !/^[A-Za-z0-9_.-]{1,100}$/.test(repo) ||
    repo === "." ||
    repo === ".." ||
    !/^[0-9a-f]{40}$/i.test(commit)
  )
    throw new Error(
      "Use a GitHub owner, repository and full 40-character commit SHA",
    );
  const parts = packagePath.split("/");
  if (
    !packagePath ||
    packagePath.length > 240 ||
    parts.some(
      (part) =>
        !part ||
        part === "." ||
        part === ".." ||
        part.startsWith(".") ||
        part.includes("\\"),
    )
  )
    throw new Error("Invalid package path");
  const name = parts.at(-1) ?? "";
  const token = await getGithubToken();
  const tree = await github(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${commit}?recursive=1`,
    token,
  );
  if (
    !tree ||
    tree.truncated ||
    !Array.isArray(tree.tree) ||
    tree.tree.length > 100000
  )
    throw new Error("GitHub tree is incomplete or too large");
  const entries = (tree.tree as TreeEntry[]).filter(
    (entry) =>
      typeof entry.path === "string" &&
      entry.path.startsWith(`${packagePath}/`) &&
      entry.type !== "tree",
  );
  if (
    entries.length === 0 ||
    entries.length > 256 ||
    entries.some(
      (entry) =>
        entry.type !== "blob" ||
        entry.mode !== "100644" ||
        !/^[0-9a-f]{40}$/i.test(entry.sha) ||
        typeof entry.size !== "number" ||
        entry.size < 0,
    )
  )
    throw new Error(
      "Package contains unsupported files, symlinks or too many entries",
    );
  if (
    entries.reduce((sum, entry) => sum + (entry.size ?? 0), 0) >
    MAX_PACKAGE_BYTES
  )
    throw new Error("Package exceeds 5 MiB");
  const files: PackageFile[] = [];
  for (const entry of entries) {
    const blob = await github(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${entry.sha}`,
      token,
    );
    if (blob.encoding !== "base64" || typeof blob.content !== "string")
      throw new Error("Unsupported GitHub blob encoding");
    const content = Buffer.from(blob.content.replace(/\s/g, ""), "base64");
    if (
      content.length !== entry.size ||
      createHash("sha1")
        .update(`blob ${content.length}\0`)
        .update(content)
        .digest("hex") !== entry.sha.toLowerCase()
    )
      throw new Error("GitHub blob failed integrity verification");
    files.push({ path: entry.path.slice(packagePath.length + 1), content });
  }
  checkFiles(files);
  return {
    name,
    source: `https://github.com/${owner}/${repo}/tree/${commit}/${packagePath}`,
    files,
  };
}
