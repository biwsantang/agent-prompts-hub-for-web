import { describe, expect, it } from "vitest";
import { mongoVectorUri } from "../src/lib/mongo-config";
describe("MongoDB vector authentication", () => {
  it("keeps AWS IAM and OIDC mechanisms distinct", () => {
    const base = { HUB_MONGODB_URI: "mongodb+srv://cluster.example.test/" };
    expect(
      new URL(
        mongoVectorUri({ ...base, MONGODB_AUTH_MECHANISM: "MONGODB-AWS" }),
      ).searchParams.get("authMechanism"),
    ).toBe("MONGODB-AWS");
    const oidc = new URL(
      mongoVectorUri({
        ...base,
        MONGODB_AUTH_MECHANISM: "MONGODB-OIDC",
        MONGODB_OIDC_ENVIRONMENT: "k8s",
      }),
    );
    expect(oidc.searchParams.get("authMechanism")).toBe("MONGODB-OIDC");
    expect(oidc.searchParams.get("authMechanismProperties")).toBe(
      "ENVIRONMENT:k8s",
    );
    expect(() =>
      mongoVectorUri({
        ...base,
        MONGODB_AUTH_MECHANISM: "MONGODB-OIDC",
        MONGODB_OIDC_ENVIRONMENT: "azure",
      }),
    ).toThrow(/TOKEN_RESOURCE/);
  });
});
