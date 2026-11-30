import { createHash } from "node:crypto";
import { createOpenAI } from "@ai-sdk/openai";
import { embed } from "ai";
import { databaseConfig } from "./database-config";
import { requiredEnv } from "./config";
import { mongoVectorUri } from "./mongo-config";
import type {
  SearchCandidate,
  SearchDocument,
  SearchIndex,
} from "./search-index";

const providers = [
  "pgvector",
  "mongodb",
  "lancedb",
  "qdrant",
  "weaviate",
  "opensearch",
  "chroma",
  "pinecone",
] as const;
type Provider = (typeof providers)[number];
type Store = {
  createIndex(args: {
    indexName: string;
    dimension: number;
    metric: "cosine";
  }): Promise<void>;
  upsert(args: {
    indexName: string;
    ids: string[];
    vectors: number[][];
    metadata: Record<string, string>[];
  }): Promise<string[]>;
  deleteVector(args: { indexName: string; id: string }): Promise<void>;
  query(args: {
    indexName: string;
    queryVector: number[];
    topK: number;
  }): Promise<{ id: string; metadata?: Record<string, unknown> }[]>;
  disconnect?: () => Promise<void>;
  close?: () => void;
};
function endpoint(value: string) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid vector endpoint URL");
  return url;
}
export function vectorConfig() {
  const value = process.env.HUB_VECTOR_PROVIDER ?? "none";
  if (value === "none") return null;
  if (!(providers as readonly string[]).includes(value))
    throw new Error("Unsupported vector provider");
  const provider = value as Provider;
  if (requiredEnv("HUB_EMBEDDING_PROVIDER") !== "openai")
    throw new Error("Unsupported embedding provider");
  const model = requiredEnv("HUB_EMBEDDING_MODEL");
  requiredEnv("OPENAI_API_KEY");
  const dimension = Number(requiredEnv("HUB_EMBEDDING_DIMENSIONS"));
  if (!Number.isInteger(dimension) || dimension < 1 || dimension > 2000)
    throw new Error("Invalid embedding dimensions");
  const locations: Partial<Record<Provider, string>> = {
    mongodb:
      process.env.HUB_MONGODB_URI?.replace(/\/\/[^/@]+@/, "//") +
      "/" +
      process.env.HUB_MONGODB_DATABASE,
    lancedb: process.env.HUB_LANCEDB_PATH,
    qdrant: process.env.HUB_QDRANT_URL,
    weaviate: `${process.env.HUB_WEAVIATE_URL}/${process.env.HUB_WEAVIATE_GRPC_PORT}`,
    opensearch: process.env.HUB_OPENSEARCH_URL,
    chroma: process.env.HUB_CHROMA_URL,
    pinecone: `${process.env.HUB_PINECONE_CLOUD}/${process.env.HUB_PINECONE_REGION}`,
  };
  const identity = JSON.stringify({
    provider,
    model,
    dimension,
    metric: "cosine",
    location: locations[provider] || "",
    embeddingEndpoint: process.env.HUB_EMBEDDING_BASE_URL || "",
  });
  const key = createHash("sha256").update(identity).digest("hex").slice(0, 20);
  return {
    provider,
    model,
    dimension,
    key,
    indexName: provider === "pinecone" ? `hub-${key}` : `hub_${key}`,
  };
}
export async function createVectorIndex(): Promise<SearchIndex> {
  const config = vectorConfig();
  if (!config) throw new Error("Vector search is disabled");
  let store: Store;
  switch (config.provider) {
    case "pgvector": {
      const { PgVector } = await import("@mastra/pg");
      store = new PgVector({
        id: "hub-pgvector",
        ...databaseConfig(),
      } as ConstructorParameters<typeof PgVector>[0]);
      break;
    }
    case "qdrant": {
      const { QdrantVector } = await import("@mastra/qdrant");
      store = new QdrantVector({
        id: "hub-qdrant",
        url: endpoint(requiredEnv("HUB_QDRANT_URL")).toString(),
        apiKey: process.env.HUB_QDRANT_API_KEY || undefined,
        timeout: 5000,
      });
      break;
    }
    case "mongodb": {
      const { MongoDBVector } = await import("@mastra/mongodb");
      store = new MongoDBVector({
        id: "hub-mongodb",
        uri: mongoVectorUri(),
        dbName: requiredEnv("HUB_MONGODB_DATABASE"),
      });
      break;
    }
    case "lancedb": {
      const { LanceVectorStore } = await import("@mastra/lance");
      store = await LanceVectorStore.create(requiredEnv("HUB_LANCEDB_PATH"), {
        id: "hub-lancedb",
      });
      break;
    }
    case "weaviate": {
      const { WeaviateVector } = await import("@mastra/weaviate");
      const url = endpoint(requiredEnv("HUB_WEAVIATE_URL"));
      const grpcSecure = process.env.HUB_WEAVIATE_GRPC_SECURE;
      if (grpcSecure && grpcSecure !== "true" && grpcSecure !== "false")
        throw new Error("HUB_WEAVIATE_GRPC_SECURE must be true or false");
      store = new WeaviateVector({
        id: "hub-weaviate",
        httpHost: url.hostname,
        httpPort: Number(url.port || (url.protocol === "https:" ? 443 : 80)),
        httpSecure: url.protocol === "https:",
        grpcHost: process.env.HUB_WEAVIATE_GRPC_HOST || url.hostname,
        grpcPort: Number(requiredEnv("HUB_WEAVIATE_GRPC_PORT")),
        grpcSecure: grpcSecure
          ? grpcSecure === "true"
          : url.protocol === "https:",
        apiKey: process.env.HUB_WEAVIATE_API_KEY || undefined,
      });
      break;
    }
    case "opensearch": {
      const { OpenSearchVector } = await import("@mastra/opensearch");
      const username = process.env.HUB_OPENSEARCH_USERNAME;
      const password = process.env.HUB_OPENSEARCH_PASSWORD;
      if (!!username !== !!password)
        throw new Error(
          "OpenSearch username and password must be set together",
        );
      store = new OpenSearchVector({
        id: "hub-opensearch",
        node: endpoint(requiredEnv("HUB_OPENSEARCH_URL")).toString(),
        ...(username && password ? { auth: { username, password } } : {}),
      });
      break;
    }
    case "chroma": {
      const { ChromaVector } = await import("@mastra/chroma");
      const url = endpoint(requiredEnv("HUB_CHROMA_URL"));
      store = new ChromaVector({
        id: "hub-chroma",
        host: url.hostname,
        port: Number(url.port || (url.protocol === "https:" ? 443 : 80)),
        ssl: url.protocol === "https:",
        ...(process.env.HUB_CHROMA_API_KEY
          ? { headers: { "x-chroma-token": process.env.HUB_CHROMA_API_KEY } }
          : {}),
      });
      break;
    }
    case "pinecone": {
      const { PineconeVector } = await import("@mastra/pinecone");
      const cloud = requiredEnv("HUB_PINECONE_CLOUD");
      if (cloud !== "aws" && cloud !== "gcp" && cloud !== "azure")
        throw new Error("Invalid Pinecone cloud");
      store = new PineconeVector({
        id: "hub-pinecone",
        apiKey: requiredEnv("HUB_PINECONE_API_KEY"),
        cloud,
        region: requiredEnv("HUB_PINECONE_REGION"),
      });
      break;
    }
  }
  return {
    async initialize(dimension) {
      await store.createIndex({
        indexName: config.indexName,
        dimension,
        metric: "cosine",
      });
    },
    async upsert(document: SearchDocument) {
      await store.upsert({
        indexName: config.indexName,
        ids: [document.id],
        vectors: [document.vector],
        metadata: [
          { promptName: document.promptName, generation: document.generation },
        ],
      });
    },
    async delete(id) {
      if (config.provider === "lancedb") {
        if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Invalid vector ID");
        const { connect } = await import("@lancedb/lancedb");
        const db = await connect(requiredEnv("HUB_LANCEDB_PATH"));
        try {
          const table = await db.openTable(config.indexName);
          await table.delete(`id = '${id}'`);
        } finally {
          db.close();
        }
      } else await store.deleteVector({ indexName: config.indexName, id });
    },
    async search(vector, limit): Promise<SearchCandidate[]> {
      const results = await store.query({
        indexName: config.indexName,
        queryVector: vector,
        topK: limit,
      });
      return results.flatMap((row) =>
        typeof row.metadata?.promptName === "string" &&
        typeof row.metadata?.generation === "string"
          ? [
              {
                id: row.id,
                promptName: row.metadata.promptName,
                generation: row.metadata.generation,
              },
            ]
          : [],
      );
    },
    async close() {
      if (store.disconnect) await store.disconnect();
      else store.close?.();
    },
  };
}
export async function embedText(value: string): Promise<number[]> {
  const config = vectorConfig();
  if (!config) throw new Error("Vector search is disabled");
  const provider = createOpenAI({
    apiKey: requiredEnv("OPENAI_API_KEY"),
    baseURL: process.env.HUB_EMBEDDING_BASE_URL || undefined,
  });
  const { embedding } = await embed({
    model: provider.embedding(config.model),
    value,
    abortSignal: AbortSignal.timeout(5000),
    providerOptions: { openai: { dimensions: config.dimension } },
  });
  if (
    embedding.length !== config.dimension ||
    embedding.some((v) => !Number.isFinite(v))
  )
    throw new Error("Embedding dimension mismatch");
  return embedding;
}
