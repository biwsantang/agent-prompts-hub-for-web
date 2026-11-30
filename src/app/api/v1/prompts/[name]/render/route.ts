import { render } from "../../../../../../../vendor/agent-prompts/scripts/validate.mjs";
import { getPrompt, catalogApiAccess } from "@/lib/catalog";
import { limitedBody } from "@/lib/request";
export async function POST(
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
  const prompt = await getPrompt(mode, name);
  if (!prompt) return new Response("Not found", { status: 404 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("JSON required", { status: 415 });
  try {
    const values: unknown = JSON.parse(
      (await limitedBody(request, 64 * 1024)).toString("utf8"),
    );
    if (
      !values ||
      typeof values !== "object" ||
      Array.isArray(values) ||
      Object.getPrototypeOf(values) !== Object.prototype
    )
      return new Response("Invalid arguments", { status: 400 });
    const text = render(prompt.metadata, prompt.body, values);
    return Response.json(
      { text },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid arguments" },
      { status: 400 },
    );
  }
}
