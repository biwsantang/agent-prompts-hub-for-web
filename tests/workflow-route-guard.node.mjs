import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlockedWorkflowPath } from "../scripts/workflow-route-guard.mjs";

test("blocks direct and encoded internal workflow endpoints", () => {
  for (const path of [
    "/.well-known/workflow/v1/flow",
    "/.well-known/%77orkflow/v1/flow",
    "/.well-known%2fworkflow/v1/flow",
    "/x/../.well-known/workflow/v1/flow",
    "/.well-known%252fworkflow/v1/flow",
    "/.well-known\\workflow/v1/flow",
    "/.well-known/workflow",
    "/bad%zz",
  ])
    assert.equal(isBlockedWorkflowPath(path), true, path);
});
test("allows ordinary app endpoints", () => {
  for (const path of [
    "/",
    "/api/v1/prompts",
    "/.well-known/oauth-protected-resource/api/mcp",
    "/prompt?x=1",
    "/api/files/50%25.txt",
  ])
    assert.equal(isBlockedWorkflowPath(path), false, path);
});
