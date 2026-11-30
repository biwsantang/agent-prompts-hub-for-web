import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { deploymentMode } from "./config";
import { getPool } from "./db";
import { checkClientToken } from "./tokens";
import { reciprocalRankFusion } from "./search-index";
import { createVectorIndex, embedText, vectorConfig } from "./vector-provider";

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
  const requestedOffset = Math.max(0, Math.min(offset, 100000));
  let config: ReturnType<typeof vectorConfig> = null;
  try {
    config = vectorConfig();
  } catch {
    /* Keyword search remains available. */
  }
  const useHybrid = !!config && !!query.trim() && requestedOffset < 900;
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
     LIMIT $4 OFFSET $3`,
    [
      mode,
      query.slice(0, 200),
      useHybrid ? 0 : requestedOffset,
      useHybrid ? Math.min(requestedOffset + 100, 1000) : 100,
    ],
  );
  if (!useHybrid || !config) return result.rows;
  try {
    const index = await createVectorIndex();
    try {
      const candidates = await index.search(
        await embedText(query.slice(0, 200)),
        Math.min(requestedOffset + 100, 1000),
      );
      if (!candidates.length)
        return result.rows.slice(requestedOffset, requestedOffset + 100);
      const valid = await getPool().query<{
        name: string;
        description: string;
        source: string;
        indexed_id: string;
      }>(
        `SELECT p.name,p.description,p.source,j.indexed_id FROM prompts p JOIN search_index_jobs j ON j.prompt_name=p.name
        WHERE p.archived_at IS NULL AND ($1='private' OR p.visibility='public') AND j.index_key=$2 AND j.generation=j.indexed_generation AND j.indexed_id=ANY($3::text[])`,
        [mode, config.key, candidates.map((c) => c.id)],
      );
      const authorized = valid.rows.map(({ name, description, source }) => ({
        name,
        description,
        source,
      }));
      const byName = new Map(
        [...result.rows, ...authorized].map((row) => [row.name, row]),
      );
      const nameById = new Map(
        valid.rows.map((row) => [row.indexed_id, row.name]),
      );
      const names = reciprocalRankFusion(
        [
          result.rows.map((row) => row.name),
          candidates.flatMap((c) => {
            const name = nameById.get(c.id);
            return name ? [name] : [];
          }),
        ],
        1000,
      );
      return names
        .slice(requestedOffset, requestedOffset + 100)
        .flatMap((name) => {
          const row = byName.get(name);
          return row ? [row] : [];
        });
    } finally {
      await index.close();
    }
  } catch {
    // Search remains available if embeddings or the derived index are unavailable.
    return result.rows.slice(requestedOffset, requestedOffset + 100);
  }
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
    !(await checkClientToken(request, "packages:read")) &&
    !(await getAuth().api.getSession({ headers: request.headers }))
  )
    return null;
  return mode;
}
