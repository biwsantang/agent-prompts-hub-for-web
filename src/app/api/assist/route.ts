import { openai } from "@ai-sdk/openai";
import { convertToModelMessages, streamText, validateUIMessages } from "ai";
import { getAuth } from "@/lib/auth";

export async function POST(request: Request) {
  const configuredOrigin = process.env.BETTER_AUTH_URL;
  if (
    !configuredOrigin ||
    request.headers.get("origin") !== new URL(configuredOrigin).origin
  )
    return new Response("Invalid origin", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("JSON required", { status: 415 });
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return new Response("Sign in required", { status: 401 });
  if (!process.env.OPENAI_API_KEY || !process.env.HUB_AI_MODEL)
    return new Response("Assistant is not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > 16_000)
    return new Response("Request too large", { status: 413 });
  try {
    const data: unknown = JSON.parse(raw);
    if (
      !data ||
      typeof data !== "object" ||
      !("messages" in data) ||
      !Array.isArray(data.messages) ||
      data.messages.length > 12
    )
      return new Response("Invalid request", { status: 400 });
    const messages = await validateUIMessages({ messages: data.messages });
    if (
      messages.some((message) =>
        message.parts.some((part) => part.type !== "text"),
      )
    )
      return new Response("Only text is supported", { status: 400 });
    const result = streamText({
      model: openai(process.env.HUB_AI_MODEL),
      system:
        "Help the user improve an agent prompt. Be concise. Do not claim to have accessed their catalog.",
      messages: await convertToModelMessages(messages),
    });
    return result.toUIMessageStreamResponse();
  } catch {
    return new Response("Invalid request", { status: 400 });
  }
}
