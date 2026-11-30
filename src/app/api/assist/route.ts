import { openai } from "@ai-sdk/openai";
import { convertToModelMessages, streamText, validateUIMessages } from "ai";
import { getAuth } from "@/lib/auth";
import { limitedBody } from "@/lib/request";
import { getPool } from "@/lib/db";
import { getSettings } from "@/lib/settings";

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
  const settings = await getSettings();
  if (
    !settings.assistantEnabled.value ||
    !process.env.OPENAI_API_KEY ||
    !settings.assistantModel.value
  )
    return new Response("Assistant is not configured", { status: 503 });
  await getPool().query(
    "DELETE FROM assistant_usage WHERE user_id=$1 AND minute < now() - interval '1 day'",
    [session.user.id],
  );
  const limit = await getPool().query(
    `INSERT INTO assistant_usage(user_id,minute,requests)
    VALUES ($1,date_trunc('minute',now()),1)
    ON CONFLICT (user_id,minute) DO UPDATE SET requests=assistant_usage.requests+1
    WHERE assistant_usage.requests < 10 RETURNING requests`,
    [session.user.id],
  );
  if (!limit.rowCount)
    return new Response("Rate limit exceeded", {
      status: 429,
      headers: { "retry-after": "60" },
    });
  try {
    const raw = await limitedBody(request, 16_000);
    const data: unknown = JSON.parse(raw.toString("utf8"));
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
      model: openai(settings.assistantModel.value),
      system:
        "Help the user improve an agent prompt. Be concise. Do not claim to have accessed their catalog.",
      messages: await convertToModelMessages(messages),
      maxOutputTokens: 1500,
    });
    return result.toUIMessageStreamResponse();
  } catch {
    return new Response("Invalid request", { status: 400 });
  }
}
