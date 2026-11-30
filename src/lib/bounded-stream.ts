import { getStreamAsBuffer, MaxBufferError, type AnyStream } from "get-stream";

/** Read no more than the stated limit, including when Content-Length is absent. */
export async function readBoundedStream(
  stream: AnyStream,
  limit: number,
  errorMessage: string,
): Promise<Buffer> {
  try {
    return await getStreamAsBuffer(stream, { maxBuffer: limit });
  } catch (error) {
    if (error instanceof MaxBufferError) throw new Error(errorMessage);
    throw error;
  }
}
