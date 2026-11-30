import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";
process.env.WORKFLOW_TARGET_WORLD ??= "@workflow/world-postgres";
const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "@lancedb/lancedb",
    "@mastra/lance",
    "@mastra/pg",
    "@mastra/qdrant",
    "@mastra/mongodb",
    "@mastra/weaviate",
    "@mastra/opensearch",
    "@mastra/chroma",
    "@mastra/pinecone",
  ],
  async rewrites() {
    return [
      { source: "/.well-known/:path*", destination: "/api/discovery/:path*" },
    ];
  },
};
export default withWorkflow(nextConfig);
