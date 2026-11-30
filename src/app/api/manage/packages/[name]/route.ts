import { getPool } from "@/lib/db";
import { authorizeMutation } from "@/lib/request";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  const { name } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
    return new Response("Not found", { status: 404 });
  const result = await getPool().query(
    "UPDATE prompts SET archived_at=now() WHERE name=$1 AND archived_at IS NULL",
    [name],
  );
  return new Response(null, { status: result.rowCount ? 204 : 404 });
}
