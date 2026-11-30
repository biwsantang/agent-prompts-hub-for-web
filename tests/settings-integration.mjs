import assert from "node:assert/strict";
const origin = process.env.HUB_TEST_ORIGIN;
const email = process.env.HUB_TEST_EMAIL;
const password = process.env.HUB_TEST_PASSWORD;
if (!origin || !email || !password)
  throw new Error("Set HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD");
const login = await fetch(`${origin}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(login.status, 200);
const cookie = login.headers
  .getSetCookie()
  .map((v) => v.split(";")[0])
  .join("; ");
const headers = { origin, cookie, "content-type": "application/json" };
const route = `${origin}/api/manage/settings`;
const post = (body, customHeaders = headers) =>
  fetch(route, {
    method: "POST",
    headers: customHeaders,
    body: JSON.stringify(body),
  });
assert.equal((await fetch(route)).status, 401);
assert.equal(
  (
    await post(
      { githubImportEnabled: false },
      { "content-type": "application/json" },
    )
  ).status,
  403,
);
const initial = await (await fetch(route, { headers })).json();
if (initial.githubImportEnabled.locked) {
  assert.equal(initial.githubImportEnabled.source, "environment");
  assert.equal(
    (await post({ githubImportEnabled: !initial.githubImportEnabled.value }))
      .status,
    409,
  );
} else {
  try {
    let response = await post({ githubImportEnabled: false });
    assert.equal(response.status, 200);
    let settings = await response.json();
    assert.equal(settings.githubImportEnabled.source, "database");
    assert.equal(settings.githubImportEnabled.value, false);
    response = await fetch(`${origin}/api/manage/github`, {
      method: "POST",
      headers,
      body: "{}",
    });
    assert.equal(response.status, 403);
    response = await post({ githubImportEnabled: null });
    assert.equal(response.status, 200);
    settings = await response.json();
    assert.equal(settings.githubImportEnabled.source, "default");
    assert.equal(settings.githubImportEnabled.value, true);
    assert.equal((await post({ assistantModel: "" })).status, 400);
  } finally {
    await post({
      githubImportEnabled:
        initial.githubImportEnabled.source === "database"
          ? initial.githubImportEnabled.value
          : null,
    });
  }
}
try {
  let response = await post({ maxPackageBytes: 1, maxTokenTtlSeconds: 10 });
  assert.equal(response.status, 200);
  const effective = await response.json();
  assert.equal(effective.maxPackageBytes.value, 1);
  const form = new FormData();
  form.set("name", "limit-test");
  form.set("source", "test");
  form.set("visibility", "private");
  form.append("paths", "PROMPT.md");
  form.append(
    "files",
    new File(
      ["---\nname: limit-test\ndescription: test\n---\n\n# Task\nTest."],
      "PROMPT.md",
    ),
  );
  response = await fetch(`${origin}/api/manage/packages`, {
    method: "POST",
    headers: { origin, cookie },
    body: form,
  });
  assert.equal(response.status, 400);
  response = await fetch(`${origin}/api/manage/tokens`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "too-long",
      scopes: ["packages:read"],
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }),
  });
  assert.equal(response.status, 400);
  if (initial.maxPackageBytes.ceiling < 5242880)
    assert.equal(
      (await post({ maxPackageBytes: initial.maxPackageBytes.ceiling + 1 }))
        .status,
      400,
    );
} finally {
  await post({
    maxPackageBytes:
      initial.maxPackageBytes.source === "database"
        ? initial.maxPackageBytes.value
        : null,
    maxTokenTtlSeconds:
      initial.maxTokenTtlSeconds.source === "database"
        ? initial.maxTokenTtlSeconds.value
        : null,
  });
}
console.log(
  "Settings authorization, precedence, limits, and enforcement passed",
);
