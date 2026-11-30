/** Deployment mode is explicit: an absent or misspelled value must never expose data. */
export function deploymentMode(
  value = process.env.HUB_MODE,
): "public" | "private" {
  if (value === "public" || value === "private") return value;
  throw new Error("HUB_MODE must be set to public or private");
}

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}
