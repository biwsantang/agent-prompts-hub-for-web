const fs = require("node:fs");
const YAML = require("yaml");
const root = "deploy/helm/prompts-hub-for-web";
const values = YAML.parse(fs.readFileSync(`${root}/values.yaml`, "utf8"));
const schema = JSON.parse(
  fs.readFileSync(`${root}/values.schema.json`, "utf8"),
);
const lines = [
  "# Chart values reference",
  "",
  "Generated from `values.yaml`. Details, constraints and deployment examples are in [README.md](README.md). Empty maps accept Kubernetes API objects where applicable.",
  "",
  "| Value | Default | Accepted values / constraints |",
  "| --- | --- | --- |",
];
function constraints(path) {
  let node = schema;
  for (const part of path.split(".")) {
    if (node?.$ref) node = schema.definitions[node.$ref.split("/").at(-1)];
    node = node?.properties?.[part];
  }
  if (node?.$ref) node = schema.definitions[node.$ref.split("/").at(-1)];
  if (!node) return "See Kubernetes API";
  const parts = [];
  if (node.type)
    parts.push(Array.isArray(node.type) ? node.type.join(" or ") : node.type);
  if (node.enum) parts.push(node.enum.map((v) => JSON.stringify(v)).join(", "));
  if (node.minimum !== undefined) parts.push(`min ${node.minimum}`);
  if (node.maximum !== undefined) parts.push(`max ${node.maximum}`);
  if (node.pattern) parts.push(`pattern: ${node.pattern}`);
  return parts.join("; ").replaceAll("|", "\\|") || "See README";
}
function visit(value, path) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length
  ) {
    for (const [key, item] of Object.entries(value))
      visit(item, path ? `${path}.${key}` : key);
    return;
  }
  const text = JSON.stringify(value).replaceAll("|", "\\|");
  lines.push(`| \`${path}\` | \`${text}\` | ${constraints(path)} |`);
}
visit(values, "");
fs.writeFileSync(`${root}/VALUES.md`, `${lines.join("\n")}\n`);
