import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getPrompt, searchPrompts } from "@/lib/catalog";
import { deploymentMode } from "@/lib/config";
const handler = createMcpHandler(
  () => {
    const server = new McpServer({
      name: "agent-prompts-hub",
      version: "0.1.0",
    });
    server.registerTool(
      "search",
      {
        description: "Search the public prompt catalog",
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
              await searchPrompts("public", query, offset ?? 0),
            ),
          },
        ],
      }),
    );
    server.registerTool(
      "get",
      {
        description: "Get a public prompt and its metadata",
        inputSchema: { name: z.string().max(64) },
      },
      async ({ name }) => {
        const prompt = await getPrompt("public", name);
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
        description: "List public prompt identities",
        inputSchema: { offset: z.number().int().min(0).max(100000).optional() },
      },
      async ({ offset }) => ({
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              (await searchPrompts("public", "", offset ?? 0)).map(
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
  if (deploymentMode() !== "public")
    return new Response("Private MCP is not configured", { status: 403 });
  return handler.fetch(request);
}
export async function GET() {
  return new Response("Method not allowed", {
    status: 405,
    headers: { allow: "POST" },
  });
}
