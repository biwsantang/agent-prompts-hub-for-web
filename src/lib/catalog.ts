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

export async function searchPrompts(mode: "public" | "private", query: string) {
  const result = await getPool().query<{
    name: string;
    description: string;
    source: string;
  }>(
    `SELECT name, description, source FROM prompts
     WHERE ($1 = 'private' OR visibility = 'public')
       AND (name ILIKE '%' || $2 || '%' OR description ILIKE '%' || $2 || '%')
     ORDER BY name LIMIT 100`,
    [mode, query.slice(0, 200)],
  );
  return result.rows;
}

export async function getPrompt(mode: "public" | "private", name: string) {
  const result = await getPool().query<{
    name: string;
    description: string;
    body: string;
    source: string;
  }>(
    "SELECT name, description, body, source FROM prompts WHERE name = $1 AND ($2 = 'private' OR visibility = 'public')",
    [name, mode],
  );
  return result.rows[0];
}
