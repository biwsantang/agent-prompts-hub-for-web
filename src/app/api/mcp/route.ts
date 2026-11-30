import { requireMcpAuth } from "@better-auth/mcp";
import { getAuth } from "@/lib/auth";
import { requiredEnv } from "@/lib/config";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getPrompt, searchPrompts } from "@/lib/catalog";
import { checkClientToken } from "@/lib/tokens";
const handler = createMcpHandler(
  () => {
    const server = new McpServer({
      name: "agent-prompts-hub",
      version: "0.1.0",
    });
    server.registerTool(
      "search",
      {
        description: "Search the private prompt catalog",
        inputSchema: {
          query: z.string().max(200),
          offset: z.number().int().min(0).max(100000).optional(),
        },
      },
      async ({ query, offset }) => ({
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              await searchPrompts("private", query, offset ?? 0),
            ),
          },
        ],
      }),
    );
    server.registerTool(
      "get",
      {
        description: "Get a private prompt and its metadata",
        inputSchema: { name: z.string().max(64) },
      },
      async ({ name }) => {
        const prompt = await getPrompt("private", name);
        return {
          content: [
            {
              type: "text" as const,
              text: prompt ? JSON.stringify(prompt) : "Not found",
            },
          ],
          isError: !prompt,
        };
      },
    );
    server.registerTool(
      "inventory",
      {
        description: "List private prompt identities",
        inputSchema: { offset: z.number().int().min(0).max(100000).optional() },
      },
      async ({ offset }) => ({
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              (await searchPrompts("private", "", offset ?? 0)).map(
                (item) => item.name,
              ),
            ),
          },
        ],
      }),
    );
    return server;
  },
  { maxRequestBodySize: 65536 },
);
export async function POST(request: Request) {
  if (await checkClientToken(request, "packages:read"))
    return handler.fetch(request);
  const resource = new URL(
    "/api/mcp",
    requiredEnv("BETTER_AUTH_URL"),
  ).toString();
  return requireMcpAuth(getAuth(), (req) => handler.fetch(req), {
    resource,
    requiredScopes: ["mcp:read"],
  })(request);
}
export async function GET() {
  return new Response("Method not allowed", {
    status: 405,
    headers: { allow: "POST" },
  });
}
