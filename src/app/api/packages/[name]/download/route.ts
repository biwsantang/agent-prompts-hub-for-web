import { zipSync } from "fflate";
import { catalogApiAccess } from "@/lib/catalog";
import { packageFiles } from "@/lib/package/store";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const mode = await catalogApiAccess(request);
  if (!mode)
    return new Response("Sign in required", {
      status: 401,
      headers: { "cache-control": "private, no-store" },
    });
  const { name } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
    return new Response("Not found", { status: 404 });
  const files = await packageFiles(name, mode);
  if (!files.length)
    return new Response("Package files unavailable; re-import this package", {
      status: 404,
    });
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) entries[`${name}/${file.path}`] = file.content;
  const zip = zipSync(entries, { level: 6 });
  return new Response(new Uint8Array(zip).buffer, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${name}.zip"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}
