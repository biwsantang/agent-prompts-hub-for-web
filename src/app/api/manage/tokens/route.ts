import { getAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { authorizeMutation, limitedBody } from "@/lib/request";
import { createClientToken, type ClientScope } from "@/lib/tokens";
export async function GET(request: Request) {
  if (!(await getAuth().api.getSession({ headers: request.headers })))
    return new Response("Unauthorized", { status: 401 });
  const result = await getPool().query(
    "SELECT id,name,scopes,created_at,expires_at,revoked_at,import_prefix FROM client_tokens ORDER BY created_at DESC LIMIT 100",
  );
  return Response.json(
    { tokens: result.rows },
    { headers: { "cache-control": "no-store" } },
  );
}
export async function POST(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  try {
    const data = JSON.parse(
      (await limitedBody(request, 4096)).toString("utf8"),
    );
    if (
      !data ||
      typeof data.name !== "string" ||
      !Array.isArray(data.scopes) ||
      typeof data.expiresAt !== "string" ||
      (data.importPrefix !== undefined && typeof data.importPrefix !== "string")
    )
      throw new Error("Invalid token settings");
    const token = await createClientToken(
      data.name,
      data.scopes as ClientScope[],
      new Date(data.expiresAt),
      typeof data.importPrefix === "string" && data.importPrefix
        ? data.importPrefix
        : undefined,
    );
    return Response.json(token, {
      status: 201,
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return new Response("Invalid token settings", { status: 400 });
  }
}
