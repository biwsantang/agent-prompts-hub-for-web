import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPool } from "../src/lib/db";
import type { SearchDocument, SearchIndex } from "../src/lib/search-index";
const embedding = vi.hoisted(() => vi.fn(async () => [1, 0, 0]));
vi.mock("../src/lib/vector-provider", () => ({
  vectorConfig: () => ({ key: "test-key", dimension: 3 }),
  embedText: embedding,
}));
import { processIndexJob } from "../src/lib/search-reconcile";
const dbUrl = process.env.HUB_TEST_DATABASE_URL;
const name = `search-test-${randomUUID()}`;
const vectors = new Map<string, SearchDocument>();
const index: SearchIndex = {
  async initialize() {},
  async upsert(doc) {
    vectors.set(doc.id, doc);
  },
  async delete(id) {
    vectors.delete(id);
  },
  async search() {
    return [];
  },
  async close() {},
};
describe.skipIf(!dbUrl)("index lifecycle with PostgreSQL", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = dbUrl;
    const existing = await getPool().query<{ count: number }>(
      "SELECT count(*)::int AS count FROM search_index_jobs",
    );
    if (existing.rows[0].count !== 0)
      throw new Error(
        "Indexing tests require a freshly migrated disposable database with no indexing jobs",
      );
    await getPool().query(
      "INSERT INTO prompts(name,description,body,metadata,source,visibility) VALUES($1,'description','body','{}','test','private')",
      [name],
    );
  });
  afterAll(async () => {
    await getPool().query("DELETE FROM prompts WHERE name=$1", [name]);
    await getPool().end();
  });
  it("indexes, replaces and removes archived content", async () => {
    expect(await processIndexJob(index)).toBe(true);
    expect(vectors.size).toBe(1);
    await getPool().query("UPDATE prompts SET body='new' WHERE name=$1", [
      name,
    ]);
    expect(await processIndexJob(index)).toBe(true);
    expect(vectors.size).toBe(1);
    await getPool().query(
      "UPDATE prompts SET archived_at=now() WHERE name=$1",
      [name],
    );
    expect(await processIndexJob(index)).toBe(true);
    expect(vectors.size).toBe(0);
  });
  it("does not acknowledge a stale generation after a concurrent update", async () => {
    await getPool().query(
      "UPDATE prompts SET archived_at=NULL,body='one' WHERE name=$1",
      [name],
    );
    embedding.mockImplementationOnce(async () => {
      await getPool().query("UPDATE prompts SET body='two' WHERE name=$1", [
        name,
      ]);
      return [1, 0, 0];
    });
    expect(await processIndexJob(index)).toBe(true);
    expect(vectors.size).toBe(0);
    expect(await processIndexJob(index)).toBe(true);
    expect(vectors.size).toBe(1);
    const { rows } = await getPool().query(
      "SELECT generation=indexed_generation AS clean FROM search_index_jobs WHERE prompt_name=$1",
      [name],
    );
    expect(rows[0].clean).toBe(true);
  });
});
