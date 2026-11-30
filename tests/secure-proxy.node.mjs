import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createSecureProxy } from "../scripts/secure-proxy.mjs";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

test("proxy preserves request and response while blocking workflow endpoints", async () => {
  let received = 0;
  const backend = http.createServer(async (req, res) => {
    received++;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    res.writeHead(201, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        url: req.url,
        method: req.method,
        host: req.headers.host,
        body: Buffer.concat(chunks).toString(),
      }),
    );
  });
  const backendPort = await listen(backend);
  const server = http.createServer(createSecureProxy(backendPort));
  const port = await listen(server);
  try {
    const result = await fetch(`http://127.0.0.1:${port}/api/test?x=1`, {
      method: "POST",
      body: "hello",
    });
    assert.equal(result.status, 201);
    assert.deepEqual(await result.json(), {
      url: "/api/test?x=1",
      method: "POST",
      host: `127.0.0.1:${port}`,
      body: "hello",
    });
    for (const path of [
      "/.well-known/workflow/v1/flow",
      "/.well-known%2fworkflow/v1/flow",
    ]) {
      const blocked = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: "POST",
      });
      assert.equal(blocked.status, 404);
    }
    assert.equal(received, 1);
  } finally {
    server.closeAllConnections();
    backend.closeAllConnections();
    await Promise.all([
      new Promise((resolve) => server.close(resolve)),
      new Promise((resolve) => backend.close(resolve)),
    ]);
  }
});

test("returns 503 when the backend is unavailable", async () => {
  const backend = http.createServer();
  const backendPort = await listen(backend);
  await new Promise((resolve) => backend.close(resolve));
  const server = http.createServer(createSecureProxy(backendPort));
  const port = await listen(server);
  try {
    assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 503);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("streams response chunks before the upstream finishes", async () => {
  let finish;
  const backend = http.createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write("data: first\n\n");
    finish = () => response.end("data: last\n\n");
  });
  const backendPort = await listen(backend);
  const server = http.createServer(createSecureProxy(backendPort));
  const port = await listen(server);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/stream`, {
      signal: AbortSignal.timeout(5000),
    });
    const reader = response.body.getReader();
    assert.equal(
      new TextDecoder().decode((await reader.read()).value),
      "data: first\n\n",
    );
    finish();
    assert.equal(
      new TextDecoder().decode((await reader.read()).value),
      "data: last\n\n",
    );
    assert.equal((await reader.read()).done, true);
  } finally {
    server.closeAllConnections();
    backend.closeAllConnections();
    await Promise.all([
      new Promise((resolve) => server.close(resolve)),
      new Promise((resolve) => backend.close(resolve)),
    ]);
  }
});
