import assert from "node:assert/strict";
const base = process.env.HUB_TEST_ORIGIN;
const email = process.env.HUB_TEST_EMAIL;
const password = process.env.HUB_TEST_PASSWORD;
if (!base || !email || !password)
  throw new Error(
    "HUB_TEST_ORIGIN, HUB_TEST_EMAIL and HUB_TEST_PASSWORD are required",
  );
let response = await fetch(`${base}/api/v1/prompts`);
assert.equal(response.status, 401);
response = await fetch(`${base}/`, { redirect: "manual" });
assert.equal(response.status, 307);
response = await fetch(`${base}/api/mcp`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{}",
});
assert.equal(response.status, 401);
response = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { origin: base, "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
assert.equal(response.status, 200);
const cookie = response.headers
  .getSetCookie()
  .map((value) => value.split(";")[0])
  .join("; ");
response = await fetch(`${base}/api/v1/prompts`, { headers: { cookie } });
assert.equal(response.status, 200);
response = await fetch(`${base}/api/auth/sign-out`, {
  method: "POST",
  headers: { origin: base, cookie },
});
assert.equal(response.status, 200);
response = await fetch(`${base}/api/v1/prompts`, { headers: { cookie } });
assert.equal(response.status, 401);
console.log(
  "Private workflow passed: anonymous denial, browser redirect, MCP denial, sign-in, and session revocation",
);
