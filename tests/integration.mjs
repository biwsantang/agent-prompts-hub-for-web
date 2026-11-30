import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unzipSync } from "fflate";
const name = `test-${randomUUID()}`;
const base = process.env.HUB_TEST_ORIGIN,
  email = process.env.HUB_TEST_EMAIL,
  password = process.env.HUB_TEST_PASSWORD;
if (!base || !email || !password)
  throw new Error(
    "HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD are required",
  );
const login = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin: base, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(login.status, 200);
const cookie = login.headers
  .getSetCookie()
  .map((value) => value.split(";")[0])
  .join("; ");
const headers = { origin: base, cookie };
function payload(valid = true) {
  const data = new FormData();
  data.set("name", name);
  data.set("source", "integration fixture");
  data.set("visibility", "private");
  data.append("paths", "PROMPT.md");
  data.append(
    "files",
    new File(
      [
        `---\nname: ${valid ? name : "wrong"}\ndescription: Sample package.\narguments:\n  - name: topic\n    description: Topic.\n---\n\n# Task\n\nRead [guide](assets/guide.md) about {{topic}}.\n`,
      ],
      "PROMPT.md",
    ),
  );
  data.append("paths", "assets/guide.md");
  data.append("files", new File(["Useful guidance."], "guide.md"));
  data.append("paths", "assets/untrusted.html");
  data.append(
    "files",
    new File(["<script>alert(1)</script>"], "untrusted.html"),
  );
  return data;
}
const upload = (valid = true) =>
  fetch(`${base}/api/manage/packages`, {
    method: "POST",
    headers,
    body: payload(valid),
  });
try {
  assert.equal((await fetch(`${base}/api/v1/prompts`)).status, 401);
  assert.equal(
    (
      await fetch(`${base}/api/manage/packages`, {
        method: "POST",
        headers: { origin: base },
        body: payload(),
      })
    ).status,
    403,
  );
  let response = await upload();
  assert.equal(response.status, 201, await response.text());
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`)).status,
    401,
  );
  response = await upload(false);
  assert.equal(response.status, 400);
  response = await fetch(`${base}/api/packages/${name}/download`, { headers });
  assert.equal(response.status, 200);
  const zip = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.equal(
    new TextDecoder().decode(zip[`${name}/assets/guide.md`]),
    "Useful guidance.",
  );
  response = await fetch(
    `${base}/api/packages/${name}/files/assets/untrusted.html`,
    { headers },
  );
  assert.equal(response.headers.get("content-disposition"), "attachment");
  response = await fetch(`${base}/api/v1/prompts/${name}/render`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ topic: "testing" }),
  });
  assert.equal(response.status, 200);
  assert.match((await response.json()).text, /about testing/);
  response = await fetch(`${base}/api/manage/packages/${name}`, {
    method: "DELETE",
    headers,
  });
  assert.equal(response.status, 204);
  response = await fetch(`${base}/api/packages/${name}/download`, { headers });
  assert.equal(response.status, 404);
  const history = await (
    await fetch(`${base}/api/manage/packages/${name}/revisions`, { headers })
  ).json();
  assert.equal(history.revisions.length, 1);
  response = await fetch(
    `${base}/api/manage/packages/${name}/revisions/${history.revisions[0].id}/restore`,
    { method: "POST", headers },
  );
  assert.equal(response.status, 204);
  assert.equal(
    (await fetch(`${base}/api/packages/${name}/download`, { headers })).status,
    200,
  );
  console.log(
    "Private browser/API workflow passed: validation, rollback, assets, rendering, archive and restore",
  );
} finally {
  await fetch(`${base}/api/manage/packages/${name}`, {
    method: "DELETE",
    headers,
  });
}
