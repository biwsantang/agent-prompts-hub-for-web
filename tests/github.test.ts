import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGithubPackage } from "../src/lib/package/github";
const credential = vi.hoisted(() => vi.fn(async () => "ghp_stored_test"));
vi.mock("../src/lib/github-credential", () => ({ getGithubToken: credential }));
const commit = "a".repeat(40);
const content = Buffer.from(
  "---\nname: sample\ndescription: Example.\n---\n\n# Task\n\nDo work.\n",
);
const sha = createHash("sha1")
  .update(`blob ${content.length}\0`)
  .update(content)
  .digest("hex");
afterEach(() => vi.unstubAllGlobals());
describe("GitHub import", () => {
  it("uses only GitHub and verifies immutable blob contents", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify(
            String(input).includes("/git/trees/")
              ? {
                  tree: [
                    {
                      path: "packages/sample/PROMPT.md",
                      type: "blob",
                      mode: "100644",
                      sha,
                      size: content.length,
                    },
                  ],
                }
              : { encoding: "base64", content: content.toString("base64") },
          ),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchGithubPackage(
      "owner",
      "repo",
      commit,
      "packages/sample",
    );
    expect(result.name).toBe("sample");
    expect(
      fetchMock.mock.calls.every(
        ([, init]) =>
          (init?.headers as Record<string, string> | undefined)
            ?.authorization === "Bearer ghp_stored_test",
      ),
    ).toBe(true);
    expect(result.files[0].content).toEqual(content);
    expect(
      fetchMock.mock.calls.every(([url]) =>
        String(url).startsWith("https://api.github.com/"),
      ),
    ).toBe(true);
  });
  it("rejects unsafe repo identifiers before any request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      fetchGithubPackage("owner@attacker", "repo", commit, "packages/sample"),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects symlinks before fetching blobs", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            tree: [
              {
                path: "packages/sample/PROMPT.md",
                type: "blob",
                mode: "120000",
                sha,
                size: content.length,
              },
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      fetchGithubPackage("owner", "repo", commit, "packages/sample"),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects tampered content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (input: RequestInfo | URL) =>
          new Response(
            JSON.stringify(
              String(input).includes("/git/trees/")
                ? {
                    tree: [
                      {
                        path: "packages/sample/PROMPT.md",
                        type: "blob",
                        mode: "100644",
                        sha,
                        size: content.length,
                      },
                    ],
                  }
                : {
                    encoding: "base64",
                    content: Buffer.alloc(content.length).toString("base64"),
                  },
            ),
          ),
      ),
    );
    await expect(
      fetchGithubPackage("owner", "repo", commit, "packages/sample"),
    ).rejects.toThrow(/integrity/);
  });
});
