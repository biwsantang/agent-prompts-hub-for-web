import { getAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  if (!(await getAuth().api.getSession({ headers: request.headers })))
    return new Response("Unauthorized", { status: 401 });
  const { name } = await params;
  const result = await getPool().query(
    "SELECT id,visibility,created_at FROM prompt_revisions WHERE prompt_name=$1 ORDER BY created_at DESC,id DESC LIMIT 100",
    [name],
  );
  return Response.json(
    { revisions: result.rows },
    { headers: { "cache-control": "private, no-store" } },
  );
}
