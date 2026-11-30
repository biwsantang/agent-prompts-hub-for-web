import { getAuth } from "./auth";
export async function authorizeMutation(request: Request) {
  const origin = process.env.BETTER_AUTH_URL;
  if (!origin || request.headers.get("origin") !== new URL(origin).origin)
    return false;
  return !!(await getAuth().api.getSession({ headers: request.headers }));
}
export async function limitedBody(request: Request, limit: number) {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > limit)
    throw new Error("Request exceeds size limit");
  if (!request.body) throw new Error("Missing request body");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Request exceeds size limit");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
