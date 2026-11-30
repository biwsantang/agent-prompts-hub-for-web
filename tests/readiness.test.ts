import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  settings: vi.fn(),
  send: vi.fn(),
  destroy: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getPool: () => ({ query: mocks.query }) }));
vi.mock("@/lib/settings", () => ({ getSettings: mocks.settings }));
vi.mock("@/lib/config", () => ({
  requiredEnv: (name: string) => process.env[name] ?? "",
}));
vi.mock("@aws-sdk/client-s3", () => ({
  HeadBucketCommand: class {},
  S3Client: class {
    send = mocks.send;
    destroy = mocks.destroy;
  },
}));
import { GET } from "../src/app/api/health/ready/route";

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.HUB_STORAGE;
  delete process.env.HUB_S3_BUCKET;
});
describe("readiness", () => {
  it("returns unavailable when PostgreSQL fails", async () => {
    mocks.query.mockRejectedValueOnce(new Error("unavailable"));
    expect((await GET()).status).toBe(503);
    expect(mocks.query.mock.calls[0][0]).toMatchObject({ query_timeout: 1500 });
  });
  it("uses an abortable S3 request and closes the client on failure", async () => {
    process.env.HUB_STORAGE = "s3";
    process.env.HUB_S3_BUCKET = "test";
    mocks.query.mockResolvedValueOnce({ rows: [] });
    mocks.settings.mockResolvedValueOnce({});
    mocks.send.mockRejectedValueOnce(new Error("unavailable"));
    expect((await GET()).status).toBe(503);
    expect(mocks.settings).toHaveBeenCalledWith(1500);
    expect(mocks.send.mock.calls[0][1].abortSignal).toBeInstanceOf(AbortSignal);
    expect(mocks.destroy).toHaveBeenCalledOnce();
  });
});
