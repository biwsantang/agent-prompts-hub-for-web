import { describe, expect, it } from "vitest";
import { checkFiles, validatePackage } from "../src/lib/package/validate";
const prompt = Buffer.from(
  "---\nname: sample\ndescription: Sample prompt.\n---\n\n# Task\n\nDo the work.\n",
);
describe("package handling", () => {
  it("validates a complete spec package", async () => {
    const result = await validatePackage("sample", [
      { path: "PROMPT.md", content: prompt },
      { path: "assets/example.txt", content: Buffer.from("example") },
    ]);
    expect(result.status).toBe("valid");
  });
  it.each([
    "../escape",
    "/absolute",
    "assets/../escape",
    ".git/config",
    "a\\b",
  ])("rejects unsafe path %s", (name) => {
    expect(() =>
      checkFiles([
        { path: "PROMPT.md", content: prompt },
        { path: name, content: Buffer.from("") },
      ]),
    ).toThrow();
  });
  it("rejects duplicate paths on case-insensitive filesystems", () => {
    expect(() =>
      checkFiles([
        { path: "PROMPT.md", content: prompt },
        { path: "prompt.md", content: prompt },
      ]),
    ).toThrow();
  });
  it("rejects mismatched package identity", async () => {
    await expect(
      validatePackage("other", [{ path: "PROMPT.md", content: prompt }]),
    ).rejects.toThrow();
  });
});
