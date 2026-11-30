import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import http from "node:http";
import { createSecureProxy } from "./secure-proxy.mjs";

const port = Number(process.env.PORT ?? 3000);
const internalPort = Number(process.env.HUB_INTERNAL_PORT ?? 3101);
if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  !Number.isInteger(internalPort) ||
  internalPort < 1 ||
  internalPort > 65535 ||
  port === internalPort
)
  throw new Error("Invalid public or internal port");
const serverArgs = existsSync("/app/server.js")
  ? ["/app/server.js"]
  : ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1"];
const backend = spawn(process.execPath, serverArgs, {
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: String(internalPort),
    HOSTNAME: "127.0.0.1",
    WORKFLOW_LOCAL_BASE_URL: `http://127.0.0.1:${internalPort}`,
    HUB_WORKFLOW_PRIVATE_LISTENER: "1",
  },
});
let shuttingDown = false;
const server = http.createServer(createSecureProxy(internalPort));
server.listen(port, process.env.HOSTNAME || "0.0.0.0");
backend.on("exit", (code, signal) => {
  server.close();
  if (!shuttingDown) process.exitCode = code ?? (signal ? 1 : 0);
});
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close();
    backend.kill(signal);
  });
