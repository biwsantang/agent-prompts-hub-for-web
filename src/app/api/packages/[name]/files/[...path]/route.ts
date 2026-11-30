import { catalogApiAccess } from "@/lib/catalog";
import { getPool } from "@/lib/db";
import { getObject } from "@/lib/storage";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string; path: string[] }> },
) {
  const mode = await catalogApiAccess(request);
  if (!mode)
    return new Response("Sign in required", {
      status: 401,
      headers: { "cache-control": "private, no-store" },
    });
  const { name, path } = await params;
  const filePath = path.join("/");
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ||
    path.some(
      (part) => !part || part === "." || part === ".." || part.includes("\\"),
    )
  )
    return new Response("Not found", { status: 404 });
  const result = await getPool().query<{
    content: Buffer | null;
    object_key: string | null;
  }>(
    `SELECT f.content,f.object_key FROM prompt_files f JOIN prompts p ON p.name=f.prompt_name WHERE p.name=$1 AND p.archived_at IS NULL AND f.path=$2 AND ($3='private' OR p.visibility='public')`,
    [name, filePath, mode],
  );
  if (!result.rowCount) return new Response("Not found", { status: 404 });
  const content =
    result.rows[0].content ??
    (await getObject(result.rows[0].object_key ?? ""));
  const extension = filePath.split(".").at(-1)?.toLowerCase();
  const types: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    txt: "text/plain; charset=utf-8",
    md: "text/plain; charset=utf-8",
  };
  const safeInline = !!extension && !!types[extension];
  return new Response(new Uint8Array(content).buffer, {
    headers: {
      "content-type": safeInline
        ? types[extension ?? ""]
        : "application/octet-stream",
      "content-disposition": safeInline ? "inline" : "attachment",
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}
