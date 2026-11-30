import { catalogApiAccess, searchPrompts } from "@/lib/catalog";
export async function GET(request: Request) {
  const mode = await catalogApiAccess(request);
  if (!mode)
    return new Response("Sign in required", {
      status: 401,
      headers: { "cache-control": "private, no-store" },
    });
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const offset = Math.max(
    0,
    Math.min(
      Number.parseInt(
        new URL(request.url).searchParams.get("offset") ?? "0",
        10,
      ) || 0,
      100000,
    ),
  );
  return Response.json(
    { version: "1", items: await searchPrompts(mode, q, offset), offset },
    { headers: { "cache-control": "private, no-store" } },
  );
}
