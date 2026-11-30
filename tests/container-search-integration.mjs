import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const {
  HUB_TEST_ORIGIN: base,
  HUB_TEST_EMAIL: email,
  HUB_TEST_PASSWORD: password,
} = process.env;
if (!base || !email || !password)
  throw new Error("Set HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD");
const name = `astronaut-${randomUUID()}`;
const login = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin: base, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(login.status, 200);
const cookie = login.headers
  .getSetCookie()
  .map((item) => item.split(";")[0])
  .join("; ");
const headers = { origin: base, cookie };
const form = new FormData();
form.set("name", name);
form.set("source", "container fixture");
form.set("visibility", "private");
form.append("paths", "PROMPT.md");
form.append(
  "files",
  new File(
    [
      `---\nname: ${name}\ndescription: space travel\n---\n\n# Task\n\nExplore stars.\n`,
    ],
    "PROMPT.md",
  ),
);
const upload = await fetch(`${base}/api/manage/packages`, {
  method: "POST",
  headers,
  body: form,
});
assert.equal(upload.status, 201, await upload.text());
try {
  let found = false;
  for (let i = 0; i < 30; i++) {
    const response = await fetch(`${base}/api/v1/prompts?q=cosmic`, {
      headers,
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    if (data.items.some((item) => item.name === name)) {
      found = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.ok(
    found,
    "worker must index the package and semantic search must find it",
  );
  const archived = await fetch(`${base}/api/manage/packages/${name}`, {
    method: "DELETE",
    headers,
  });
  assert.equal(archived.status, 204);
  const response = await fetch(`${base}/api/v1/prompts?q=cosmic`, { headers });
  const data = await response.json();
  assert.ok(
    !data.items.some((item) => item.name === name),
    "archived package must not be returned",
  );
  console.log(
    "Containerized upload, workflow indexing, semantic search and archive passed",
  );
} finally {
  await fetch(`${base}/api/manage/packages/${name}`, {
    method: "DELETE",
    headers,
  });
}
