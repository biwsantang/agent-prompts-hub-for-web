import { z } from "zod";
import { getSettings } from "@/lib/settings";
import { fetchGithubPackage } from "@/lib/package/github";
import { savePackage } from "@/lib/package/store";
import { authorizeMutation, limitedBody } from "@/lib/request";
const schema = z
  .object({
    owner: z.string().max(39),
    repo: z.string().max(100),
    commit: z.string().length(40),
    path: z.string().max(240),
    visibility: z.literal("private"),
  })
  .strict();
export async function POST(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  if (!(await getSettings()).githubImportEnabled.value)
    return new Response("GitHub import disabled", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("JSON required", { status: 415 });
  try {
    const input = schema.parse(
      JSON.parse((await limitedBody(request, 4096)).toString("utf8")),
    );
    const result = await fetchGithubPackage(
      input.owner,
      input.repo,
      input.commit,
      input.path,
    );
    await savePackage(
      result.name,
      result.source,
      input.visibility,
      result.files,
    );
    return Response.json({ name: result.name, source: result.source });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Import failed" },
      { status: 400 },
    );
  }
}
