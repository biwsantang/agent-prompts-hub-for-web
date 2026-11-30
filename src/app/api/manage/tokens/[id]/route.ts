import { getPool } from "@/lib/db";
import { authorizeMutation } from "@/lib/request";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return new Response("Not found", { status: 404 });
  const result = await getPool().query(
    "UPDATE client_tokens SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL",
    [id],
  );
  return new Response(null, { status: result.rowCount ? 204 : 404 });
}
