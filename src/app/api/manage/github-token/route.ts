import { getAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { encryptGithubToken } from "@/lib/github-credential";
import { authorizeMutation, limitedBody } from "@/lib/request";
export async function GET(request: Request) {
  if (!(await getAuth().api.getSession({ headers: request.headers })))
    return new Response("Unauthorized", { status: 401 });
  const result = await getPool().query(
    "SELECT updated_at FROM github_credential WHERE singleton=true",
  );
  return Response.json(
    {
      configured: !!result.rowCount,
      updatedAt: result.rows[0]?.updated_at ?? null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
export async function PUT(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("JSON required", { status: 415 });
  let input: unknown;
  try {
    input = JSON.parse((await limitedBody(request, 4096)).toString("utf8"));
  } catch {
    return new Response("Invalid request", { status: 400 });
  }
  if (
    !input ||
    typeof input !== "object" ||
    !("token" in input) ||
    typeof input.token !== "string" ||
    !/^[\x21-\x7e]{1,1024}$/.test(input.token)
  )
    return new Response("Invalid token", { status: 400 });
  const encrypted = encryptGithubToken(input.token);
  await getPool().query(
    "INSERT INTO github_credential(singleton,encrypted_token) VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET encrypted_token=excluded.encrypted_token,updated_at=now()",
    [encrypted],
  );
  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });
}
export async function DELETE(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  await getPool().query("DELETE FROM github_credential WHERE singleton=true");
  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });
}
