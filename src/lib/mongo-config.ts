/** Preserve Atlas URI options while keeping AWS IAM and OIDC distinct. */
export function mongoVectorUri(
  env: Record<string, string | undefined> = process.env,
) {
  const raw = env.HUB_MONGODB_URI;
  if (!raw) throw new Error("HUB_MONGODB_URI is required");
  const uri = new URL(raw);
  if (uri.protocol !== "mongodb:" && uri.protocol !== "mongodb+srv:")
    throw new Error("Invalid MongoDB URI");
  const mechanism = env.MONGODB_AUTH_MECHANISM;
  if (
    mechanism &&
    mechanism !== "MONGODB-AWS" &&
    mechanism !== "MONGODB-OIDC" &&
    mechanism !== "SCRAM-SHA-256"
  )
    throw new Error("Unsupported MongoDB authentication mechanism");
  const existing = uri.searchParams.get("authMechanism");
  if (mechanism && existing && existing.toUpperCase() !== mechanism)
    throw new Error("MongoDB authentication mechanism conflicts with URI");
  if (mechanism) uri.searchParams.set("authMechanism", mechanism);
  if (mechanism === "MONGODB-AWS")
    uri.searchParams.set("authSource", "$external");
  if (mechanism === "MONGODB-OIDC" && env.MONGODB_OIDC_ENVIRONMENT) {
    if (uri.searchParams.has("authMechanismProperties"))
      throw new Error(
        "Set MongoDB OIDC properties in the URI or environment, not both",
      );
    const kind = env.MONGODB_OIDC_ENVIRONMENT;
    if (!["k8s", "azure", "gcp"].includes(kind))
      throw new Error("Unsupported MongoDB OIDC environment");
    const audience = env.MONGODB_OIDC_TOKEN_RESOURCE;
    if (kind !== "k8s" && !audience)
      throw new Error("MONGODB_OIDC_TOKEN_RESOURCE is required");
    uri.searchParams.set(
      "authMechanismProperties",
      `ENVIRONMENT:${kind}${audience ? `,TOKEN_RESOURCE:${audience}` : ""}`,
    );
  }
  return uri.toString();
}
