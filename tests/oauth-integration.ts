import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { getAuth } from "../src/lib/auth";
import { getPool } from "../src/lib/db";

const origin = process.env.HUB_TEST_ORIGIN;
const email = process.env.HUB_TEST_EMAIL;
const password = process.env.HUB_TEST_PASSWORD;
if (!origin || !email || !password)
  throw new Error("Set HUB_TEST_ORIGIN, HUB_TEST_EMAIL, and HUB_TEST_PASSWORD");
const resource = `${origin}/api/mcp`;
const login = await fetch(`${origin}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(login.status, 200, await login.clone().text());
const cookie = login.headers
  .getSetCookie()
  .map((value) => value.split(";")[0])
  .join("; ");
const metadataClient = process.env.HUB_TEST_CIMD_CLIENT;
const redirectUri = metadataClient
  ? process.env.HUB_TEST_CIMD_REDIRECT
  : "http://127.0.0.1:39391/callback";
if (!redirectUri)
  throw new Error(
    "Set HUB_TEST_CIMD_REDIRECT when using external client metadata",
  );
const auth = getAuth();
const client = metadataClient
  ? { client_id: metadataClient }
  : await auth.api.adminCreateOAuthClient({
      headers: new Headers({ cookie, origin }),
      body: {
        client_name: "Integration client",
        redirect_uris: [redirectUri],
        token_endpoint_auth_method: "none",
        application_type: "native",
        resources: [resource],
        scope: "mcp:read",
      },
    });
try {
  const metadata = await fetch(
    `${origin}/.well-known/oauth-protected-resource/api/mcp`,
  );
  assert.equal(metadata.status, 200);
  assert.equal((await metadata.json()).resource, resource);
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirectUri,
    scope: "mcp:read",
    state: "test-state",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    resource,
  });
  const anonymous = await fetch(
    `${origin}/api/auth/oauth2/authorize?${query}`,
    { redirect: "manual" },
  );
  assert.equal(anonymous.status, 200, await anonymous.clone().text());
  const loginUrl = new URL((await anonymous.json()).url, origin);
  assert.equal(loginUrl.pathname, "/login");
  const resumedLogin = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      oauth_query: loginUrl.search.slice(1),
    }),
  });
  assert.equal(resumedLogin.status, 200, await resumedLogin.clone().text());
  assert.match(JSON.stringify(await resumedLogin.json()), /consent/);
  let response = await fetch(`${origin}/api/auth/oauth2/authorize?${query}`, {
    headers: { cookie },
    redirect: "manual",
  });
  assert.equal(response.status, 200, await response.clone().text());
  const location = (await response.json()).url;
  assert.ok(location);
  const consentUrl = new URL(location, origin);
  assert.equal(consentUrl.pathname, "/consent");
  const tampered = new URL(consentUrl);
  tampered.searchParams.set("scope", "mcp:write");
  const invalidConsent = await fetch(tampered, { headers: { cookie } });
  assert.match(await invalidConsent.text(), /Invalid or expired/);
  response = await fetch(consentUrl, { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.match(
    await response.text(),
    metadataClient ? /Visual Studio Code/ : /Integration client/,
  );
  response = await fetch(`${origin}/api/auth/oauth2/consent`, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({
      accept: true,
      oauth_query: consentUrl.search.slice(1),
    }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  const consent = await response.json();
  const callback = new URL(consent.url);
  assert.equal(callback.searchParams.get("state"), "test-state");
  const code = callback.searchParams.get("code");
  assert.ok(code);
  response = await fetch(`${origin}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code,
      code_verifier: verifier,
      resource,
    }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  const token = (await response.json()).access_token as string;
  const claims = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  );
  assert.equal(claims.aud, resource);
  assert.ok(claims.scope.split(" ").includes("mcp:read"));
  const denied = await fetch(resource, {
    method: "POST",
    headers: {
      authorization: "Bearer invalid",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(denied.status, 401);
  assert.match(
    denied.headers.get("www-authenticate") || "",
    /resource_metadata/,
  );
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  const mcp = new Client({ name: "oauth-test", version: "1" });
  await mcp.connect(transport);
  const tools = await mcp.listTools();
  assert.ok(tools.tools.some((tool) => tool.name === "search"));
  await mcp.close();
  console.log("OAuth discovery, consent, PKCE, token exchange and MCP passed");
} finally {
  await getPool().query('DELETE FROM "oauthClient" WHERE "clientId"=$1', [
    client.client_id,
  ]);
  await getPool().end();
}
