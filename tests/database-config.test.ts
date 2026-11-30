import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { Signer } from "@aws-sdk/rds-signer";
import { describe, expect, it, vi } from "vitest";
import { databaseConfig } from "../src/lib/database-config";

describe("PostgreSQL authentication", () => {
  it("preserves ordinary password connection configuration", () => {
    expect(
      databaseConfig({ DATABASE_URL: "postgres://user:pass@localhost/db" }),
    ).toEqual({ connectionString: "postgres://user:pass@localhost/db" });
  });
  it("uses a fresh token callback with certificate verification in IAM mode", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "hub-rds-test-"));
    try {
      const ca = path.join(dir, "ca.pem");
      writeFileSync(ca, "test ca");
      const env = {
        DATABASE_URL: "postgres://hub@db.example.test:5432/hub",
        HUB_DATABASE_AUTH: "aws-iam",
        HUB_DATABASE_CA_FILE: ca,
        AWS_REGION: "us-east-1",
      };
      const config = databaseConfig(env);
      expect(config.ssl).toEqual({ ca: "test ca", rejectUnauthorized: true });
      expect(typeof config.password).toBe("function");
      const spy = vi
        .spyOn(Signer.prototype, "getAuthToken")
        .mockResolvedValueOnce("first")
        .mockResolvedValueOnce("second");
      if (typeof config.password !== "function")
        throw new Error("missing callback");
      expect(await config.password()).toBe("first");
      expect(await config.password()).toBe("second");
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
      expect(
        typeof (
          new pg.Client(config) as unknown as {
            connectionParameters: { password: unknown };
          }
        ).connectionParameters.password,
      ).toBe("function");
      expect(() =>
        databaseConfig({
          ...env,
          DATABASE_URL: "postgres://hub:secret@db.example.test/hub",
        }),
      ).toThrow(/no password/);
      expect(() =>
        databaseConfig({
          ...env,
          DATABASE_URL: "postgres://hub@db.example.test/hub?sslmode=disable",
        }),
      ).toThrow(/TLS/);
      expect(() =>
        databaseConfig({
          ...env,
          DATABASE_URL: "postgres://hub@db.example.test/hub?ssl=0",
        }),
      ).toThrow(/TLS/);
      expect(() =>
        databaseConfig({ ...env, HUB_DATABASE_CA_FILE: "" }),
      ).toThrow(/required/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
