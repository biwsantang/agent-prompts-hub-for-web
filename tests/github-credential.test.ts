import { afterEach, describe, expect, it } from "vitest";
import {
  decryptGithubToken,
  encryptGithubToken,
} from "../src/lib/github-credential";
const original = process.env.BETTER_AUTH_SECRET;
afterEach(() => {
  if (original === undefined) delete process.env.BETTER_AUTH_SECRET;
  else process.env.BETTER_AUTH_SECRET = original;
});
describe("GitHub token encryption", () => {
  it("encrypts with a random nonce and rejects tampering or a different key", () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-at-least-32-characters-long";
    const first = encryptGithubToken("ghp_test_only");
    const second = encryptGithubToken("ghp_test_only");
    expect(first).not.toContain("ghp_test_only");
    expect(first).not.toBe(second);
    expect(decryptGithubToken(first)).toBe("ghp_test_only");
    const parts = first.split(".");
    const data = Buffer.from(parts[3], "base64url");
    data[0] ^= 1;
    parts[3] = data.toString("base64url");
    expect(() => decryptGithubToken(parts.join("."))).toThrow();
    process.env.BETTER_AUTH_SECRET = "another-secret-at-least-32-characters";
    expect(() => decryptGithubToken(first)).toThrow();
  });
});
