import { describe, expect, it, vi } from "vitest";
import { readBoundedStream } from "../src/lib/bounded-stream";

describe("bounded stream reads", () => {
  it("accepts the limit and rejects excess data without a content length", async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.enqueue(new Uint8Array([4, 5]));
      },
      cancel,
    });
    await expect(readBoundedStream(stream, 4, "too large")).rejects.toThrow(
      "too large",
    );
    expect(cancel).toHaveBeenCalled();
    const exact = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3, 4]));
        controller.close();
      },
    });
    expect(await readBoundedStream(exact, 4, "too large")).toEqual(
      Buffer.from([1, 2, 3, 4]),
    );
  });
});
