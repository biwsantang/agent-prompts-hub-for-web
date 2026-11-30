import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { Upload } from "./upload";
import { GithubImport } from "./github";
import { Tokens } from "./tokens";
import { Remove } from "./remove";
import { Logout } from "./logout";
import { getPool } from "@/lib/db";
import { Restore } from "./restore";
import { getSettings } from "@/lib/settings";
import { SettingsPanel } from "./settings";
import { SearchStatus } from "./search-status";
export const dynamic = "force-dynamic";
export default async function Manage() {
  if (!(await getAuth().api.getSession({ headers: await headers() })))
    redirect("/login");
  const { rows: prompts } = await getPool().query<{
    name: string;
    archived_at: Date | null;
    revisions: Array<{ id: string; visibility: string; created_at: string }>;
  }>(`SELECT p.name,p.archived_at,
  COALESCE(json_agg(json_build_object('id',r.id,'visibility',r.visibility,'created_at',r.created_at) ORDER BY r.created_at DESC) FILTER (WHERE r.id IS NOT NULL),'[]') AS revisions
  FROM prompts p LEFT JOIN prompt_revisions r ON r.prompt_name=p.name GROUP BY p.name ORDER BY p.name LIMIT 100`);
  return (
    <main id="main" className="login">
      <a href="/">← Catalog</a> <Logout />
      <div>
        <div className="eyebrow">YOUR COLLECTION</div>
        <h1>
          Publish a package<span>.</span>
        </h1>
        <p>
          Select a folder containing PROMPT.md and its supporting files.
          Existing packages with the same name are replaced after validation.
        </p>
        <Upload />
        <GithubImport />
        <Tokens />
        <SettingsPanel initial={await getSettings()} />
        <SearchStatus />
        <h2>Saved packages</h2>
        <ul>
          {prompts.map((prompt) => (
            <li key={prompt.name}>
              <a href={`/prompts/${encodeURIComponent(prompt.name)}`}>
                {prompt.name}
              </a>{" "}
              {prompt.archived_at ? (
                " (archived)"
              ) : (
                <Remove name={prompt.name} />
              )}
              <ul>
                {prompt.revisions.map((revision) => (
                  <li key={revision.id}>
                    {new Date(revision.created_at).toISOString()} ·{" "}
                    {revision.visibility}{" "}
                    <Restore
                      name={prompt.name}
                      revision={revision.id}
                      visibility={revision.visibility}
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
