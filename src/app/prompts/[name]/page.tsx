import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { getPrompt, requireCatalogAccess } from "@/lib/catalog";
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
        <ReactMarkdown>{prompt.body}</ReactMarkdown>
      </div>
      <p>Source: {prompt.source}</p>
    </main>
  );
}
