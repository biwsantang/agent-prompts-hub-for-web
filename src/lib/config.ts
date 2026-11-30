/** The self-hosted registry is always private; legacy public mode fails closed. */
export function deploymentMode(value = process.env.HUB_MODE): "private" {
  if (value === undefined || value === "private") return "private";
  throw new Error("HUB_MODE must be private");
}
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}
