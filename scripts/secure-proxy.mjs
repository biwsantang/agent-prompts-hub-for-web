import { createProxyMiddleware } from "http-proxy-middleware";
import { isBlockedWorkflowPath } from "./workflow-route-guard.mjs";

export function createSecureProxy(internalPort) {
  const proxy = createProxyMiddleware({
    target: `http://127.0.0.1:${internalPort}`,
    on: {
      error(_error, _request, response) {
        if (!response.headersSent) response.writeHead(503);
        response.end();
      },
    },
  });
  return (request, response) => {
    if (isBlockedWorkflowPath(request.url ?? "/")) {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("Not found");
      return;
    }
    void proxy(request, response, () => {
      if (!response.headersSent) response.writeHead(503);
      response.end();
    });
  };
}
