import { getAuth } from "@/lib/auth";
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const url = new URL(request.url);
  url.pathname = `/.well-known/${path.join("/")}`;
  return getAuth().handler(new Request(url, request));
}
