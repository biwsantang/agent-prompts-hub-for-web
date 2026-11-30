import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getObject, putObject } from "../src/lib/storage";
let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "hub-storage-test-"));
  process.env.HUB_STORAGE = "volume";
  process.env.HUB_STORAGE_ROOT = root;
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  delete process.env.HUB_STORAGE;
  delete process.env.HUB_STORAGE_ROOT;
});
describe("volume storage", () => {
  it("writes content-addressed objects and deduplicates safely", async () => {
    const content = Buffer.from("hello");
    const key = await putObject(content);
    expect(key).toMatch(/^volume:[a-f0-9]{64}$/);
    expect(await putObject(content)).toBe(key);
    expect(await getObject(key)).toEqual(content);
    const hash = key.slice(7);
    expect(await readFile(path.join(root, hash.slice(0, 2), hash))).toEqual(
      content,
    );
  });
  it("rejects corrupted stored objects", async () => {
    const key = await putObject(Buffer.from("hello"));
    const hash = key.slice(7);
    await writeFile(path.join(root, hash.slice(0, 2), hash), "tampered");
    await expect(getObject(key)).rejects.toThrow(/checksum/);
  });
  it("rejects oversized volume objects before reading them all into memory", async () => {
    const key = await putObject(Buffer.from("hello"));
    const hash = key.slice(7);
    await writeFile(
      path.join(root, hash.slice(0, 2), hash),
      Buffer.alloc(5 * 1024 * 1024 + 1),
    );
    await expect(getObject(key)).rejects.toThrow(/size limit/);
  });
  it("rejects attacker-controlled paths", async () => {
    await expect(getObject("../../escape")).rejects.toThrow(
      /Invalid object key/,
    );
  });
});
