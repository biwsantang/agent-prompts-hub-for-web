import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { ConsentForm } from "./consent-form";

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === "string") params.append(key, value);
    else if (value) for (const item of value) params.append(key, item);
  }
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  const query = new URLSearchParams(
    [...params].filter(([key]) => signed.has(key)),
  ).toString();
  const auth = getAuth();
  if (!(await verifyOAuthQueryParams(query, (await auth.$context).secret)))
    return <main>Invalid or expired authorization request.</main>;
  const clientId = params.get("client_id");
  if (!clientId) return <main>Invalid authorization request.</main>;
  let client: { client_name?: string | null };
  try {
    client = await auth.api.getOAuthClientPublic({
      query: { client_id: clientId },
      headers: await headers(),
    });
  } catch {
    return <main>Sign in and restart this authorization request.</main>;
  }
  return (
    <main className="login">
      <div>
        <h1>Connect an MCP client</h1>
        <p>
          Client name (self-reported): {client.client_name || "Unnamed client"}
        </p>
        <p>Client ID: {clientId}</p>
        <p>Redirect destination: {params.get("redirect_uri")}</p>
        <p>Requested access: {params.get("scope")}</p>
        <ConsentForm />
      </div>
    </main>
  );
}
