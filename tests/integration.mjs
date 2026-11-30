import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unzipSync } from "fflate";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
const name = `test-${randomUUID()}`;
const base = process.env.HUB_TEST_ORIGIN;
const email = process.env.HUB_TEST_EMAIL;
const password = process.env.HUB_TEST_PASSWORD;
if (!base || !email || !password)
  throw new Error(
    "HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD are required",
  );
const sign = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin: base, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(sign.status, 200);
const cookie = sign.headers
  .getSetCookie()
  .map((value) => value.split(";")[0])
  .join("; ");
function payload(visibility, valid = true) {
  const data = new FormData();
  data.set("name", name);
  data.set("source", "integration fixture");
  data.set("visibility", visibility);
  data.append("paths", "PROMPT.md");
  data.append(
    "files",
    new File(
      [
        `---\nname: ${valid ? name : "wrong"}\ndescription: Sample package.\narguments:\n  - name: topic\n    description: Topic to explore.\n---\n\n# Task\n\nRead [guide](assets/guide.md) about {{topic}}.\n`,
      ],
      "PROMPT.md",
    ),
  );
  data.append("paths", "assets/guide.md");
  data.append("files", new File(["# Guide\n\nUseful guidance.\n"], "guide.md"));
  data.append("paths", "assets/untrusted.html");
  data.append(
    "files",
    new File(["<script>alert(1)</script>"], "untrusted.html"),
  );
  return data;
}
const write = (data) =>
  fetch(`${base}/api/manage/packages`, {
    method: "POST",
    headers: { origin: base, cookie },
    body: data,
  });
try {
  assert.equal(
    (
      await fetch(`${base}/api/manage/packages`, {
        method: "POST",
        headers: { origin: base },
        body: payload("public"),
      })
    ).status,
    403,
  );
  let response = await write(payload("private"));
  assert.equal(response.status, 200, await response.text());
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`)).status,
    404,
  );
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/files/assets/guide.md`)).status,
    404,
  );
  response = await write(payload("public", false));
  assert.equal(response.status, 400);
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`)).status,
    404,
  );
  response = await write(payload("public"));
  assert.equal(response.status, 200, await response.text());
  let rendered = await fetch(`${base}/api/v1/prompts/${name}/render`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(rendered.status, 400);
  rendered = await fetch(`${base}/api/v1/prompts/${name}/render`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ topic: "testing" }),
  });
  assert.equal(rendered.status, 200);
  assert.match((await rendered.json()).text, /about testing/);
  const searchResponse = await fetch(
    `${base}/api/v1/prompts?q=${encodeURIComponent(name)}`,
  );
  assert.equal(searchResponse.status, 200);
  assert.ok(
    (await searchResponse.json()).items.some((item) => item.name === name),
  );
  const client = new Client({ name: "hub-integration", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`)),
  );
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map((tool) => tool.name).sort(), [
    "get",
    "inventory",
    "search",
  ]);
  const found = await client.callTool({ name: "get", arguments: { name } });
  assert.match(JSON.stringify(found), new RegExp(name));
  const inventory = await client.callTool({
    name: "inventory",
    arguments: { offset: 0 },
  });
  assert.match(JSON.stringify(inventory), new RegExp(name));
  const search = await client.callTool({
    name: "search",
    arguments: { query: name, offset: 0 },
  });
  assert.match(JSON.stringify(search), new RegExp(name));
  await client.close();
  response = await fetch(`${base}/api/packages/${name}/download`);
  assert.equal(response.status, 200);
  const zip = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.equal(
    new TextDecoder().decode(zip[`${name}/assets/guide.md`]),
    "# Guide\n\nUseful guidance.\n",
  );
  response = await fetch(`${base}/api/packages/${name}/files/assets/guide.md`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Useful guidance/);
  response = await fetch(
    `${base}/api/packages/${name}/files/assets/untrusted.html`,
  );
  assert.equal(
    response.headers.get("content-type"),
    "application/octet-stream",
  );
  assert.equal(response.headers.get("content-disposition"), "attachment");
  assert.equal(
    (
      await fetch(`${base}/api/manage/packages/${name}`, {
        method: "DELETE",
        headers: { origin: base },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${base}/api/manage/packages/${name}`, {
        method: "DELETE",
        headers: { origin: base, cookie },
      })
    ).status,
    204,
  );
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`)).status,
    404,
  );
  const historyResponse = await fetch(
    `${base}/api/manage/packages/${name}/revisions`,
    { headers: { cookie } },
  );
  assert.equal(historyResponse.status, 200);
  const history = await historyResponse.json();
  assert.equal(history.revisions.length, 2);
  const publicRevision = history.revisions.find(
    (revision) => revision.visibility === "public",
  );
  assert.ok(publicRevision);
  const restored = await fetch(
    `${base}/api/manage/packages/${name}/revisions/${publicRevision.id}/restore`,
    { method: "POST", headers: { origin: base, cookie } },
  );
  assert.equal(restored.status, 204);
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`)).status,
    200,
  );
  console.log(
    "Package workflow passed: auth, private, rollback, publish, ZIP, archive, and restore",
  );
} finally {
  await fetch(`${base}/api/manage/packages/${name}`, {
    method: "DELETE",
    headers: { origin: base, cookie },
  });
}
