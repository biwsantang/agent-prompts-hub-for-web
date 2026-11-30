import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createVectorIndex } from "../src/lib/vector-provider";
const index = await createVectorIndex();
const id = randomUUID();
try {
  await index.initialize(3);
  await index.upsert({
    id,
    promptName: "vector-test",
    generation: "1",
    vector: [1, 0, 0],
  });
  let matches = await index.search([1, 0, 0], 5);
  assert.ok(
    matches.some(
      (result) => result.id === id && result.promptName === "vector-test",
    ),
  );
  await index.upsert({
    id,
    promptName: "vector-test",
    generation: "2",
    vector: [0, 1, 0],
  });
  matches = await index.search([0, 1, 0], 5);
  assert.ok(
    matches.some((result) => result.id === id && result.generation === "2"),
  );
  await index.delete(id);
  matches = await index.search([0, 1, 0], 5);
  assert.ok(matches.every((result) => result.id !== id));
  console.log(`${process.env.HUB_VECTOR_PROVIDER} integration passed`);
} finally {
  await index.close();
}
