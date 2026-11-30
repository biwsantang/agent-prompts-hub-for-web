import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db";
import { searchPrompts } from "../src/lib/catalog";
import { processIndexJob } from "../src/lib/search-reconcile";
import { createVectorIndex, vectorConfig } from "../src/lib/vector-provider";
const name = `astronaut-${randomUUID()}`;
const config = vectorConfig();
if (!config) throw new Error("Set vector test configuration");
const index = await createVectorIndex();
try {
  await index.initialize(config.dimension);
  await getPool().query(
    "INSERT INTO prompts(name,description,body,metadata,source,visibility) VALUES($1,'space travel','stars','{}','fixture','private')",
    [name],
  );
  while (await processIndexJob(index)) {
    /* drain */
  }
  let found = await searchPrompts("private", "cosmic");
  assert.ok(
    found.some((p) => p.name === name),
    "semantic result must be returned even without keyword match",
  );
  await getPool().query("UPDATE prompts SET body='banana' WHERE name=$1", [
    name,
  ]);
  found = await searchPrompts("private", "cosmic");
  assert.ok(
    !found.some((p) => p.name === name),
    "stale vector must not be returned",
  );
  while (await processIndexJob(index)) {
    /* drain */
  }
  found = await searchPrompts("private", "banana");
  assert.ok(found.some((p) => p.name === name));
  await getPool().query("UPDATE prompts SET archived_at=now() WHERE name=$1", [
    name,
  ]);
  found = await searchPrompts("private", "banana");
  assert.ok(
    !found.some((p) => p.name === name),
    "archived prompt must never be returned",
  );
  while (await processIndexJob(index)) {
    /* drain */
  }
  console.log(`${config.provider} indexing and hybrid-search lifecycle passed`);
} finally {
  await getPool().query("DELETE FROM prompts WHERE name=$1", [name]);
  await index.close();
  await getPool().end();
}
