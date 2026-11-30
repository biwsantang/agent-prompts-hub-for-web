import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import MarkdownIt from 'markdown-it';
import Ajv2020 from 'ajv/dist/2020.js';

const schema = JSON.parse(fs.readFileSync(new URL('../schemas/prompt.schema.json', import.meta.url)));
const schemaCheck = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
const placeholder = /(?<!\\)\{\{([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\}\}/g;

export function validate(directory) {
  const errors = [];
  const codes = [];
  const add = (code, message) => { errors.push(message); codes.push(code); };
  const result = (data, body, status) => ({ errors, codes: [...new Set(codes)], data, body, status: status ?? (errors.length ? 'invalid' : 'valid') });
  let text;
  try {
    const packageRoot = fs.realpathSync(directory);
    const entry = fs.realpathSync(path.join(packageRoot, 'PROMPT.md'));
    if (!entry.startsWith(packageRoot + path.sep)) throw new Error('PROMPT.md outside package root');
    text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(entry));
  }
  catch (error) { add('entry', `PROMPT.md: ${error.message}`); return result(); }
  const match = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)([\s\S]*)$/.exec(text);
  if (!match) { add('frontmatter', 'Invalid YAML frontmatter delimiters'); return result(); }
  let data;
  try {
    const document = YAML.parseDocument(match[1], { uniqueKeys: true, version: '1.2', schema: 'core' });
    if (document.errors.length || document.warnings.length) throw document.errors[0] ?? document.warnings[0];
    let invalidKey = false;
    let duplicateKey = false;
    YAML.visit(document, { Map(_, mapping) {
      const seen = new Set();
      for (const pair of mapping.items) {
        const key = YAML.isAlias(pair.key) ? pair.key.resolve(document) : pair.key;
        if (YAML.isAlias(pair.key) && !key) throw new Error('unresolved alias in mapping key');
        if (!YAML.isScalar(key) || typeof key.value !== 'string') { invalidKey = true; continue; }
        if (seen.has(key.value)) duplicateKey = true;
        seen.add(key.value);
      }
    } });
    if (duplicateKey) { add('yaml', 'duplicate mapping key after alias resolution'); return result(); }
    if (invalidKey) { add('schema', 'mapping keys must resolve to strings'); return result(); }
    data = document.toJS({ maxAliasCount: 100 });
  }
  catch (error) { add('yaml', `Invalid YAML: ${error.message}`); return result(); }
  const version = data?.metadata?.['agent-prompts-version'];
  if (typeof version === 'string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(version) && version !== '0.1') { add('unsupported-version', `Unsupported format version: ${version}`); return result(data, match[2], 'unsupported'); }
  const supportRoot = fs.realpathSync(directory);
  const visited = new Set();
  function checkSupportingDirectory(dir) {
    try {
      const resolved = fs.realpathSync(dir);
      if (!resolved.startsWith(supportRoot + path.sep)) throw new Error('outside package root');
      if (visited.has(resolved)) return;
      visited.add(resolved);
      for (const entry of fs.readdirSync(resolved, { withFileTypes: true })) {
        const child = path.join(resolved, entry.name);
        if (entry.name.toLowerCase() === 'prompt.md') add('nested-prompt', `nested prompt entry: ${child}`);
        else if (entry.isDirectory() || (entry.isSymbolicLink() && fs.existsSync(child) && fs.statSync(child).isDirectory())) checkSupportingDirectory(child);
      }
    } catch (error) { add('support-directory', `cannot inspect supporting directory ${dir}: ${error.message}`); }
  }
  for (const name of ['examples', 'assets', 'evals']) {
    const dir = path.join(/* turbopackIgnore: true */ supportRoot, name);
    try { fs.lstatSync(dir); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    checkSupportingDirectory(dir);
  }
  if (!schemaCheck(data)) for (const error of schemaCheck.errors) add('schema', `${error.instancePath || '/'} ${error.message}`);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return result(data, match[2]);
  if (typeof data.name === 'string' && data.name !== path.basename(path.resolve(directory))) add('package-name', 'name must match package directory');
  if (!match[2].trim()) add('body', 'Markdown body must not be empty');
  const names = Array.isArray(data.arguments) ? data.arguments.map(arg => arg?.name).filter(name => typeof name === 'string') : [];
  if (new Set(names).size !== names.length) add('duplicate-argument', 'duplicate argument name');
  for (const found of match[2].matchAll(placeholder)) if (!names.includes(found[1])) add('undeclared-argument', `undeclared argument: ${found[1]}`);
  const root = fs.realpathSync(directory);
  function checkLocal(relative, expectedSkill = false, base = root) {
    try {
      const candidate = fs.realpathSync(path.resolve(base, decodeURIComponent(relative.split(/[?#]/, 1)[0])));
      if (candidate !== root && !candidate.startsWith(root + path.sep)) throw new Error('outside package root');
      if (expectedSkill) {
        const skillFile = fs.realpathSync(path.join(candidate, 'SKILL.md'));
        if (!skillFile.startsWith(root + path.sep) || !fs.statSync(skillFile).isFile()) throw new Error('SKILL.md outside package root or not a file');
      }
    } catch (error) { add('local-reference', `unsafe or missing local path ${relative} from ${base}: ${error.message}`); }
  }
  if (Array.isArray(data.skills)) for (const skill of data.skills) if (typeof skill === 'string' && skill.startsWith('./')) checkLocal(skill, true);
  const markdown = new MarkdownIt({ html: true });
  function visibleText(children) {
    return children.map(child => ['text', 'code_inline'].includes(child.type) ? child.content : child.type === 'image' ? visibleText(child.children ?? []) : ['softbreak', 'hardbreak'].includes(child.type) ? ' ' : '').join('');
  }
  function headingIds(source) {
    const tokens = markdown.parse(source, {});
    const used = new Set();
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== 'heading_open') continue;
      const children = tokens[i + 1]?.children ?? [];
      const label = visibleText(children);
      const base = label.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replace(/ /g, '-');
      let id = base; let suffix = 0;
      while (used.has(id)) id = `${base}-${++suffix}`;
      used.add(id);
    }
    return used;
  }
  function checkAnchor(target, currentFile, source) {
    if (!target.includes('#')) return;
    try {
      const [before, rawFragment] = target.split('#', 2);
      if (!rawFragment) return;
      const name = decodeURIComponent(rawFragment);
      const relative = before.split('?', 1)[0];
      const file = relative ? fs.realpathSync(path.resolve(path.dirname(currentFile), decodeURIComponent(relative))) : fs.realpathSync(currentFile);
      if (file !== root && !file.startsWith(root + path.sep)) throw new Error('outside package root');
      if (!/\.(?:md|markdown)$/i.test(file)) return;
      const content = relative ? new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)) : source;
      const body = relative && file === fs.realpathSync(path.join(root, 'PROMPT.md')) ? content.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '') : content;
      if (!headingIds(body).has(name)) add('markdown-anchor', `missing Markdown heading anchor #${name} in ${file}`);
    } catch (error) { add('local-reference', `cannot inspect Markdown anchor ${target} from ${currentFile}: ${error.message}`); }
  }
  function checkMarkdown(source, currentFile) {
    const base = path.dirname(currentFile);
    const inlineText = [];
    for (const token of markdown.parse(source, {})) {
      if (token.type !== 'inline') continue;
      let text = '';
      for (const child of token.children ?? []) {
        if (child.type === 'text' || child.type === 'code_inline') text += child.content;
        else if (child.type === 'softbreak' || child.type === 'hardbreak') text += ' ';
        const target = child.type === 'link_open' ? child.attrGet('href') : child.type === 'image' ? child.attrGet('src') : null;
        if (target && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) {
          if (!/^[#?]/.test(target)) checkLocal(target, false, base);
          checkAnchor(target, currentFile, source);
        }
      }
      inlineText.push(text);
    }
    return inlineText;
  }
  const inlineText = checkMarkdown(match[2], path.join(root, 'PROMPT.md'));
  function checkSupportingMarkdown(directory, ancestors = new Set()) {
    try {
      const real = fs.realpathSync(directory);
      if (real !== root && !real.startsWith(root + path.sep)) throw new Error('outside package root');
      if (ancestors.has(real)) return;
      const next = new Set(ancestors).add(real);
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.name === '.git') continue;
        const child = path.join(directory, entry.name);
        if (directory === root && entry.name === 'PROMPT.md') continue;
        if (entry.isDirectory() || (entry.isSymbolicLink() && fs.existsSync(child) && fs.statSync(child).isDirectory())) {
          checkSupportingMarkdown(child, next);
        } else if (/\.(?:md|markdown)$/i.test(entry.name)) {
          const resolved = fs.realpathSync(child);
          if (resolved !== root && !resolved.startsWith(root + path.sep)) throw new Error(`outside package root: ${child}`);
          const source = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(resolved));
          checkMarkdown(source, child);
        }
      }
    } catch (error) { add('local-reference', `cannot inspect supporting Markdown at ${directory}: ${error.message}`); }
  }
  checkSupportingMarkdown(root);
  for (const field of ['skills', 'mcp']) if (Array.isArray(data[field])) for (const reference of data[field]) {
    if (typeof reference !== 'string' || !reference.trim()) continue;
    const escaped = reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mention = new RegExp(`(?<![\\p{L}\\p{N}_-])${escaped}(?![\\p{L}\\p{N}_-])`, 'u');
    if (!inlineText.some(text => mention.test(text))) add('missing-capability-mention', `body does not name ${field} reference: ${reference}`);
  }
  return result(data, match[2]);
}

export function render(data, body, values = {}) {
  const version = data.metadata?.['agent-prompts-version'];
  if (version !== undefined && (typeof version !== 'string' || !/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(version))) throw new Error('invalid-version');
  if (version !== undefined && version !== '0.1') throw new Error('unsupported-version');
  if (Object.hasOwn(data, 'compatibility') || (data.arguments ?? []).some(arg => Object.hasOwn(arg, 'required'))) throw new Error('invalid-package');
  const args = new Map((data.arguments ?? []).map(arg => [arg.name, arg]));
  for (const found of body.matchAll(placeholder)) if (!args.has(found[1])) throw new Error(`undeclared-argument: ${found[1]}`);
  for (const arg of args.values()) if (!Object.hasOwn(values, arg.name)) throw new Error(`missing required argument: ${arg.name}`);
  for (const [name, value] of Object.entries(values)) if (!args.has(name) || typeof value !== 'string') throw new Error(`invalid argument value: ${name}`);
  return body.replace(/(\\?)\{\{([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\}\}/g, (_, escape, name) => escape ? `{{${name}}}` : (Object.hasOwn(values, name) ? values[name] : ''));
}


// Resolution is a pure lookup over a client-supplied inventory, not installation or access.
export function validateInventory(inventory) {
  if (!Array.isArray(inventory) || inventory.some(item => !item || !['skill', 'mcp'].includes(item.kind) || typeof item.reference !== 'string' || !item.reference.trim() || typeof item.identity !== 'string' || !item.identity.trim())) throw new Error('invalid-inventory');
}

export function resolveReference(kind, reference, inventory) {
  if (!['skill', 'mcp'].includes(kind) || typeof reference !== 'string' || !reference.trim()) throw new Error('invalid resolution input');
  validateInventory(inventory);
  if (kind === 'skill' && reference.startsWith('./')) return { status: 'local' };
  const matches = new Set(inventory.filter(item => item.kind === kind && item.reference === reference).map(item => item.identity));
  if (!matches.size) return { status: 'missing' };
  if (matches.size > 1) return { status: 'ambiguous' };
  return { status: 'resolved', identity: [...matches][0] };
}

export function resolveCapabilities(data, inventory) {
  validateInventory(inventory);
  return ['skills', 'mcp'].flatMap(field => (data[field] ?? []).map(reference => {
    const kind = field === 'skills' ? 'skill' : 'mcp';
    return { kind, reference, ...resolveReference(kind, reference, inventory) };
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error('Usage: node scripts/validate.mjs <prompt-directory>'); process.exitCode = 2; }
  else { const result = validate(dir); if (result.errors.length) { console.error(result.errors.join('\n')); process.exitCode = 1; } else console.log('Valid prompt package (structural checks only; review capability instructions; external references not resolved).'); }
}
