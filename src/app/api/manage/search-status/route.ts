import { getAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { vectorConfig } from "@/lib/vector-provider";
export async function GET(request: Request) {
  if (!(await getAuth().api.getSession({ headers: request.headers })))
    return new Response("Unauthorized", { status: 401 });
  try {
    const config = vectorConfig();
    if (!config)
      return Response.json(
        { enabled: false },
        { headers: { "cache-control": "no-store" } },
      );
    const { rows } = await getPool().query<{ pending: number; failed: number }>(
      `SELECT count(*) FILTER (WHERE indexed_generation IS DISTINCT FROM generation OR index_key IS DISTINCT FROM $1)::int AS pending, count(*) FILTER (WHERE last_error IS NOT NULL)::int AS failed FROM search_index_jobs`,
      [config.key],
    );
    return Response.json(
      {
        enabled: true,
        provider: config.provider,
        model: config.model,
        pending: rows[0].pending,
        failed: rows[0].failed,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { enabled: true, error: "Search configuration is invalid" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
