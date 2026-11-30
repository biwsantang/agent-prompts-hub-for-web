import { savePackage } from "@/lib/package/store";
import { authorizeMutation, limitedBody } from "@/lib/request";
export async function POST(request: Request) {
  if (!(await authorizeMutation(request)))
    return new Response("Unauthorized", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;"))
    return new Response("Multipart form required", { status: 415 });
  try {
    const body = await limitedBody(request, 6 * 1024 * 1024);
    const form = await new Request(request.url, {
      method: "POST",
      headers: { "content-type": request.headers.get("content-type") ?? "" },
      body,
    }).formData();
    const name = form.get("name");
    const source = form.get("source");
    const visibility = form.get("visibility");
    const entries = form.getAll("files");
    const paths = form.getAll("paths");
    if (
      typeof name !== "string" ||
      typeof source !== "string" ||
      (visibility !== "public" && visibility !== "private") ||
      entries.length !== paths.length ||
      entries.length > 256
    )
      return new Response("Invalid package", { status: 400 });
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
    await savePackage(name, source, visibility, files);
    return Response.json({ name });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid package" },
      { status: 400 },
    );
  }
}
