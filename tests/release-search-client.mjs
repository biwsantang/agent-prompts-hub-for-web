import assert from "node:assert/strict";
const base = "http://127.0.0.1:3000";
const login = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin: base, "content-type": "application/json" },
  body: JSON.stringify({
    email: "release@example.test",
    password: "release-test-password",
  }),
});
assert.equal(login.status, 200);
const cookie = login.headers
  .getSetCookie()
  .map((item) => item.split(";")[0])
  .join("; ");
const headers = { origin: base, cookie };
const form = new FormData();
form.set("name", "release-fixture");
form.set("source", "release-test");
form.set("visibility", "private");
form.append("paths", "PROMPT.md");
form.append(
  "files",
  new File(
    [
      "---\nname: release-fixture\ndescription: space travel\n---\n\n# Task\n\nExplore stars.\n",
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
let found = false;
for (let attempt = 0; attempt < 30; attempt++) {
  const response = await fetch(`${base}/api/v1/prompts?q=cosmic`, { headers });
  assert.equal(response.status, 200);
  const data = await response.json();
  if (data.items.some((item) => item.name === "release-fixture")) {
    found = true;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
assert.ok(found, "worker must index the uploaded prompt");
const archived = await fetch(`${base}/api/manage/packages/release-fixture`, {
  method: "DELETE",
  headers,
});
assert.equal(archived.status, 204);
const result = await (
  await fetch(`${base}/api/v1/prompts?q=cosmic`, { headers })
).json();
assert.ok(!result.items.some((item) => item.name === "release-fixture"));
console.log(
  "Release images: upload, workflow indexing, semantic search and archive passed",
);
