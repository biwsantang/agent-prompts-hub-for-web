import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { authorizeMutation, limitedBody } from "@/lib/request";
import { getSettings } from "@/lib/settings";

const inputSchema = z
  .object({
    assistantEnabled: z.boolean().nullable().optional(),
    assistantModel: z.string().trim().min(1).max(128).nullable().optional(),
    githubImportEnabled: z.boolean().nullable().optional(),
    maxPackageBytes: z.number().int().min(1).max(5242880).nullable().optional(),
    maxTokenTtlSeconds: z
      .number()
      .int()
      .min(1)
      .max(31536000)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
export async function GET(request: Request) {
  if (!(await getAuth().api.getSession({ headers: request.headers })))
    return new Response("Unauthorized", { status: 401 });
  return Response.json(await getSettings(), {
    headers: { "cache-control": "no-store" },
  });
}
export async function POST(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  try {
    const input = inputSchema.parse(
      JSON.parse((await limitedBody(request, 4096)).toString("utf8")),
    );
    const current = await getSettings();
    for (const key of Object.keys(input) as (keyof typeof input)[])
      if (current[key].locked)
        return new Response(`${key} is controlled by the deployment`, {
          status: 409,
        });
    for (const key of ["maxPackageBytes", "maxTokenTtlSeconds"] as const) {
      const proposed = input[key];
      if (proposed != null && proposed > (current[key].ceiling ?? 0))
        return new Response(`${key} exceeds the deployment maximum`, {
          status: 400,
        });
    }
    const columns = {
      assistantEnabled: "assistant_enabled",
      assistantModel: "assistant_model",
      githubImportEnabled: "github_import_enabled",
      maxPackageBytes: "max_package_bytes",
      maxTokenTtlSeconds: "max_token_ttl_seconds",
    } as const;
    const keys = Object.keys(input) as (keyof typeof input)[];
    const assignments = keys.map((key, i) => `${columns[key]}=$${i + 1}`);
    await getPool().query(
      `INSERT INTO admin_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING`,
    );
    await getPool().query(
      `UPDATE admin_settings SET ${assignments.join(",")},updated_at=now() WHERE singleton=true`,
      keys.map((key) => input[key]),
    );
    return Response.json(await getSettings(), {
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return new Response("Invalid settings", { status: 400 });
  }
}
