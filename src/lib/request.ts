import { getAuth } from "./auth";
import { checkClientToken } from "./tokens";
import { readBoundedStream } from "./bounded-stream";
export async function authorizeMutation(
  request: Request,
  allowImportToken = false,
) {
  if (allowImportToken && (await checkClientToken(request, "packages:import")))
    return true;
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
  return readBoundedStream(request.body, limit, "Request exceeds size limit");
}
