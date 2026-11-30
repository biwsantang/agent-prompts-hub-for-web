import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validate, render, resolveReference } from '../scripts/validate.mjs';

const suite = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));
if (suite.suite_version !== 2) throw new Error(`Unsupported conformance suite version: ${suite.suite_version}`);
let failures = 0;
function check(id, fn) {
  try { fn(); console.log(`PASS ${id}`); }
  catch (error) { failures++; console.error(`FAIL ${id}: ${error.message}`); }
}
for (const item of suite.validation) check(`validation/${item.id}`, () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-prompts-conformance-'));
  try {
    const dir = path.join(temp, item.package); fs.mkdirSync(dir);
    for (const [name, value] of Object.entries(item.files ?? {})) { const file = path.join(dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); }
    for (const [name, hex] of Object.entries(item.files_hex ?? {})) { const file = path.join(dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(hex, 'hex')); }
    for (const [name, value] of Object.entries(item.outside ?? {})) fs.writeFileSync(path.join(temp, name), value);
    for (const [name, target] of Object.entries(item.symlinks ?? {})) { const file = path.join(dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.symlinkSync(path.resolve(dir, target), file); }
    if (item.entry_symlink) { fs.writeFileSync(path.join(temp, 'outside-prompt.md'), item.prompt); fs.symlinkSync(path.join(temp, 'outside-prompt.md'), path.join(dir, 'PROMPT.md')); }
    else fs.writeFileSync(path.join(dir, 'PROMPT.md'), item.prompt);
    const actual = validate(dir);
    if (item.expect.statusOneOf) {
      assert.ok(item.expect.statusOneOf.includes(actual.status), `unexpected status ${actual.status}`);
      if (actual.status === 'invalid' && item.expect.codeIfInvalid) assert.ok(actual.codes.includes(item.expect.codeIfInvalid));
    } else assert.equal(actual.status, item.expect.status);
    if (item.expect.metadata) assert.deepEqual(actual.data.metadata, item.expect.metadata);
    if (item.expect.code) assert.ok(actual.codes.includes(item.expect.code), `expected ${item.expect.code}, got ${actual.codes}`);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
for (const item of suite.rendering) check(`rendering/${item.id}`, () => {
  const data = { arguments: item.arguments, metadata: item.metadata, ...(item.extra ?? {}) };
  if (item.expect.error) {
    const patterns = { 'unsupported-version': /unsupported-version/, 'missing-required': /missing required argument/, 'invalid-value': /invalid argument value/, 'undeclared-argument': /undeclared-argument/, 'invalid-version': /invalid-version/, 'invalid-package': /invalid-package/ };
    assert.throws(() => render(data, item.body, item.values), patterns[item.expect.error]);
  } else assert.equal(render(data, item.body, item.values), item.expect.output);
});
for (const item of suite.resolution) check(`resolution/${item.id}`, () => {
  if (item.expect.error) assert.throws(() => resolveReference(item.kind, item.reference, item.inventory), new RegExp(item.expect.error));
  else assert.deepEqual(resolveReference(item.kind, item.reference, item.inventory), item.expect);
});
if (failures) { console.error(`${failures} conformance cases failed`); process.exitCode = 1; }
else console.log(`${suite.validation.length + suite.rendering.length + suite.resolution.length} conformance cases passed`);
