import assert from "node:assert/strict";
import { getPool } from "../src/lib/db";
import { getGithubToken } from "../src/lib/github-credential";
const origin = process.env.HUB_TEST_ORIGIN;
const email = process.env.HUB_TEST_EMAIL;
const password = process.env.HUB_TEST_PASSWORD;
if (!origin || !email || !password)
  throw new Error("Set HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD");
const endpoint = `${origin}/api/manage/github-token`;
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
const token = "ghp_disposable_test_value";
try {
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal(
    (
      await fetch(endpoint, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      })
    ).status,
    403,
  );
  let response = await fetch(endpoint, {
    method: "PUT",
    headers,
    body: JSON.stringify({ token }),
  });
  assert.equal(response.status, 204);
  const record = await getPool().query(
    "SELECT encrypted_token FROM github_credential WHERE singleton=true",
  );
  assert.ok(!record.rows[0].encrypted_token.includes(token));
  assert.equal(await getGithubToken(), token);
  response = await fetch(endpoint, { headers });
  const status = await response.text();
  assert.equal(JSON.parse(status).configured, true);
  assert.ok(!status.includes(token));
  response = await fetch(endpoint, {
    method: "PUT",
    headers,
    body: JSON.stringify({ token: "ghp_replacement_value" }),
  });
  assert.equal(response.status, 204);
  assert.equal(await getGithubToken(), "ghp_replacement_value");
  assert.equal(
    (await fetch(endpoint, { method: "DELETE", headers })).status,
    204,
  );
  assert.equal(await getGithubToken(), undefined);
  assert.equal(
    (await (await fetch(endpoint, { headers })).json()).configured,
    false,
  );
  console.log(
    "GitHub token save, encryption, replacement, removal and authorization passed",
  );
} finally {
  await getPool().query("DELETE FROM github_credential");
  await getPool().end();
}
