import { describe, expect, it } from "vitest";
import { deploymentMode } from "../src/lib/config";

describe("deployment mode", () => {
  it("allows explicitly configured modes", () => {
    expect(() => deploymentMode("public")).toThrow();
    expect(deploymentMode("private")).toBe("private");
  });
  it("fails closed on invalid configuration", () => {
    expect(() => deploymentMode("PUBLIC")).toThrow();
    expect(() => deploymentMode("")).toThrow();
  });
});
