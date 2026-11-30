import { createHash } from "node:crypto";
import { savePackage } from "@/lib/package/store";
import { authorizeMutation, limitedBody } from "@/lib/request";
import { checkClientToken } from "@/lib/tokens";
export async function POST(request: Request) {
  if (!(await authorizeMutation(request, true)))
    return new Response("Unauthorized", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;"))
    return new Response("Multipart form required", { status: 415 });
  try {
    const body = await limitedBody(request, 6 * 1024 * 1024);
    const form = await new Request(request.url, {
      method: "POST",
      headers: { "content-type": request.headers.get("content-type") ?? "" },
      body: Uint8Array.from(body),
    }).formData();
    const name = form.get("name");
    const source = form.get("source");
    const visibility = form.get("visibility");
    const entries = form.getAll("files");
    const paths = form.getAll("paths");
    if (
      typeof name !== "string" ||
      typeof source !== "string" ||
      visibility !== "private" ||
      entries.length !== paths.length ||
      entries.length > 256
    )
      return new Response("Invalid package", { status: 400 });
    if (
      !(await authorizeMutation(request)) &&
      !(await checkClientToken(request, "packages:import", name))
    )
      return new Response("Token does not allow this package", { status: 403 });
    const files = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const filePath = paths[i];
      if (!(entry instanceof File) || typeof filePath !== "string")
        throw new Error("Invalid file");
      files.push({
        path: filePath,
        content: Buffer.from(await entry.arrayBuffer()),
      });
    }
    const token = request.headers.get("authorization");
    const key = request.headers.get("idempotency-key");
    if (token && (!key || !/^[A-Za-z0-9_.:-]{1,128}$/.test(key)))
      return new Response(
        "A valid Idempotency-Key is required for client tokens",
        { status: 400 },
      );
    const receipt =
      token && key
        ? {
            actor: createHash("sha256").update(token).digest(),
            key,
            request: createHash("sha256")
              .update(
                JSON.stringify({
                  name,
                  source,
                  visibility,
                  files: files.map((f) => ({
                    path: f.path,
                    hash: createHash("sha256").update(f.content).digest("hex"),
                  })),
                }),
              )
              .digest(),
          }
        : undefined;
    const result = await savePackage(name, source, visibility, files, receipt);
    return Response.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid package" },
      {
        status:
          error instanceof Error && error.message.startsWith("Idempotency key")
            ? 409
            : 400,
      },
    );
  }
}
