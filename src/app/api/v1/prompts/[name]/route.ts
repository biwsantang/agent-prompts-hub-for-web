import { getPrompt, catalogApiAccess } from "@/lib/catalog";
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
  const item = await getPrompt(mode, name);
  if (!item) return new Response("Not found", { status: 404 });
  return Response.json(
    {
      version: "1",
      item,
      download: `/api/packages/${encodeURIComponent(name)}/download`,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
