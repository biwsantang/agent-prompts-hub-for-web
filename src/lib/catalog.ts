import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { deploymentMode } from "./config";
import { getPool } from "./db";

export async function requireCatalogAccess() {
  const mode = deploymentMode();
  if (mode === "private") {
    const session = await getAuth().api.getSession({
      headers: await headers(),
    });
    if (!session) redirect("/login");
  }
  return mode;
}

export async function searchPrompts(
  mode: "public" | "private",
  query: string,
  offset = 0,
) {
  const result = await getPool().query<{
    name: string;
    description: string;
    source: string;
  }>(
    `SELECT name, description, source FROM prompts
     WHERE archived_at IS NULL AND ($1 = 'private' OR visibility = 'public')
       AND ($2 = '' OR position(lower($2) in lower(name)) > 0 OR position(lower($2) in lower(description)) > 0
         OR to_tsvector('simple', name || ' ' || description) @@ websearch_to_tsquery('simple', $2))
     ORDER BY (lower(name)=lower($2)) DESC, ts_rank(to_tsvector('simple',name || ' ' || description),websearch_to_tsquery('simple',$2)) DESC, name
     LIMIT 100 OFFSET $3`,
    [mode, query.slice(0, 200), Math.max(0, Math.min(offset, 100000))],
  );
  return result.rows;
}

export async function getPrompt(mode: "public" | "private", name: string) {
  const result = await getPool().query<{
    name: string;
    description: string;
    body: string;
    source: string;
    metadata: { arguments?: Array<{ name: string; description: string }> };
  }>(
    "SELECT name, description, body, source, metadata FROM prompts WHERE name = $1 AND archived_at IS NULL AND ($2 = 'private' OR visibility = 'public')",
    [name, mode],
  );
  return result.rows[0];
}

/** API clients receive an authorization error instead of an HTML redirect. */
export async function catalogApiAccess(request: Request) {
  const mode = deploymentMode();
  if (
    mode === "private" &&
    !(await getAuth().api.getSession({ headers: request.headers }))
  )
    return null;
  return mode;
}
