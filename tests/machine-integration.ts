import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { getPool } from "../src/lib/db";
import { createClientToken } from "../src/lib/tokens";
const origin = process.env.HUB_TEST_ORIGIN;
if (!origin) throw new Error("HUB_TEST_ORIGIN is required");
const name = `ci-${randomUUID()}`;
const expiry = new Date(Date.now() + 3600000);
const writer = await createClientToken(
  "integration writer",
  ["packages:import"],
  expiry,
  "ci-",
);
const reader = await createClientToken(
  "integration reader",
  ["packages:read"],
  expiry,
);
const auth = (token: string) => ({ authorization: `Bearer ${token}` });
function payload(extra = "", packageName = name) {
  const form = new FormData();
  form.set("name", packageName);
  form.set("source", "automated test");
  form.set("visibility", "private");
  form.append("paths", "PROMPT.md");
  form.append(
    "files",
    new File(
      [
        `---\nname: ${packageName}\ndescription: Automated test.\n---\n\n# Task\n\nDo work ${extra}.\n`,
      ],
      "PROMPT.md",
    ),
  );
  form.append("paths", "assets/file.txt");
  form.append("files", new File(["asset content"], "file.txt"));
  return form;
}
try {
  assert.equal((await fetch(`${origin}/api/v1/prompts`)).status, 401);
  assert.equal(
    (await fetch(`${origin}/api/v1/prompts`, { headers: auth(writer.token) }))
      .status,
    401,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/manage/tokens`, {
        method: "POST",
        headers: { ...auth(writer.token), "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/manage/github`, {
        method: "POST",
        headers: { ...auth(writer.token), "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/mcp`, {
        method: "POST",
        headers: { ...auth(writer.token), "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/v1/imports`, {
        method: "POST",
        headers: { ...auth(writer.token), "idempotency-key": "other" },
        body: payload("", `outside-${randomUUID()}`),
      })
    ).status,
    403,
  );
  const send = (extra = "") =>
    fetch(`${origin}/api/v1/imports`, {
      method: "POST",
      headers: { ...auth(writer.token), "idempotency-key": "test-run" },
      body: payload(extra),
    });
  let response = await send();
  assert.equal(response.status, 201, await response.text());
  response = await send();
  assert.equal(response.status, 200, await response.text());
  response = await send("changed");
  assert.equal(response.status, 409);
  assert.equal(
    (
      await fetch(`${origin}/api/manage/packages/${name}`, {
        method: "DELETE",
        headers: auth(writer.token),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/packages/${name}/download`, {
        headers: auth(reader.token),
      })
    ).status,
    200,
  );
  const transport = new StreamableHTTPClientTransport(
    new URL(`${origin}/api/mcp`),
    { requestInit: { headers: auth(reader.token) } },
  );
  const client = new Client({ name: "hub-machine-test", version: "1.0" });
  await client.connect(transport);
  const result = await client.callTool({ name: "get", arguments: { name } });
  assert.match(JSON.stringify(result), new RegExp(name));
  await client.close();
  await getPool().query(
    "UPDATE client_tokens SET revoked_at=now() WHERE id=$1",
    [reader.id],
  );
  assert.equal(
    (await fetch(`${origin}/api/v1/prompts`, { headers: auth(reader.token) }))
      .status,
    401,
  );
  console.log(
    "Machine workflow passed: private access, scoped tokens, idempotency, MCP, and revocation",
  );
} finally {
  await getPool().query("UPDATE prompts SET archived_at=now() WHERE name=$1", [
    name,
  ]);
  await getPool().query(
    "UPDATE client_tokens SET revoked_at=now() WHERE id=ANY($1::uuid[])",
    [[writer.id, reader.id]],
  );
  await getPool().end();
}
