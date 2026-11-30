import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import { getPrompt, requireCatalogAccess } from "@/lib/catalog";
import { Prepare } from "./prepare";
export const dynamic = "force-dynamic";
export default async function PromptPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const mode = await requireCatalogAccess();
  const prompt = await getPrompt(mode, (await params).name);
  if (!prompt) notFound();
  return (
    <main id="main" className="detail">
      <Link href="/">← All prompts</Link>
      <div className="eyebrow">AGENT PROMPT</div>
      <h1>{prompt.name.replaceAll("-", " ")}</h1>
      <p>{prompt.description}</p>
      <div className="document">
        <ReactMarkdown
          urlTransform={(url) => {
            if (
              url.startsWith("#") ||
              /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)
            )
              return defaultUrlTransform(url);
            const match = /^([^?#]*)([?#].*)?$/.exec(url);
            if (!match?.[1]) return "";
            const segments = match[1].replace(/^\.\//, "").split("/");
            if (
              segments.some(
                (segment) => !segment || segment === "." || segment === "..",
              )
            )
              return "";
            return `/api/packages/${encodeURIComponent(prompt.name)}/files/${segments.map(encodeURIComponent).join("/")}${match[2] ?? ""}`;
          }}
        >
          {prompt.body}
        </ReactMarkdown>
      </div>
      <Prepare name={prompt.name} args={prompt.metadata.arguments ?? []} />
      <p>Source: {prompt.source}</p>
      <a href={`/api/packages/${encodeURIComponent(prompt.name)}/download`}>
        Download complete package ↓
      </a>
    </main>
  );
}
