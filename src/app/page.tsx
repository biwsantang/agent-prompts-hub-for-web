import { Assistant } from "./assistant";
import Link from "next/link";
import { requireCatalogAccess, searchPrompts } from "@/lib/catalog";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; offset?: string }>;
}) {
  const mode = await requireCatalogAccess();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const offset = Math.max(
    0,
    Math.min(Number.parseInt(params.offset ?? "0", 10) || 0, 100000),
  );
  const prompts = await searchPrompts(mode, q, offset);
  return (
    <>
      <header>
        <Link className="wordmark" href="/">
          ✳ <span>Agent Prompts</span>
          <em>hub</em>
        </Link>
        <Link className="header-note" href="/manage">
          Manage collection ↗
        </Link>
      </header>
      <main id="main">
        <section className="hero">
          <div className="eyebrow">
            <span /> THE PROMPT LIBRARY
          </div>
          <h1>
            Good work starts with
            <br />
            <i>a better prompt.</i>
          </h1>
          <p>
            Discover, adapt, and share reusable instructions for the work you do
            with agents.
          </p>
          <form className="search" action="/">
            <label htmlFor="q">Search prompts</label>
            <div>
              <span aria-hidden="true">⌕</span>
              <input
                id="q"
                name="q"
                defaultValue={q}
                placeholder="Try ‘review a pull request’"
              />
              <button type="submit">
                Search <span>↗</span>
              </button>
            </div>
          </form>
        </section>
        <section className="catalog">
          <div className="catalog-heading">
            <div>
              <div className="eyebrow">THE COLLECTION</div>
              <h2>
                Explore prompts<span>.</span>
              </h2>
            </div>
            <p>
              {prompts.length} {prompts.length === 1 ? "prompt" : "prompts"}
              {q ? ` matching “${q}”` : " in this collection"}
            </p>
          </div>
          {prompts.length === 0 ? (
            <div className="empty">
              <b>No prompts found</b>
              <p>
                {q
                  ? "Try a different search."
                  : "Import an Agent Prompts package to start your collection."}
              </p>
            </div>
          ) : (
            <div className="grid">
              {prompts.map((p, index) => (
                <Link
                  className="card"
                  href={`/prompts/${encodeURIComponent(p.name)}`}
                  key={p.name}
                >
                  <div className="card-top">
                    <span>0{index + 1} / PROMPT</span>
                    <span>↗</span>
                  </div>
                  <h3>{p.name.replaceAll("-", " ")}</h3>
                  <p>{p.description}</p>
                  <div className="card-foot">
                    VIEW PROMPT <span>→</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <nav aria-label="Catalog pages">
            {offset > 0 && (
              <Link
                href={`/?q=${encodeURIComponent(q)}&offset=${Math.max(0, offset - 100)}`}
              >
                ← Previous
              </Link>
            )}{" "}
            {prompts.length === 100 && (
              <Link
                href={`/?q=${encodeURIComponent(q)}&offset=${offset + 100}`}
              >
                Next →
              </Link>
            )}
          </nav>
        </section>
      </main>
      <Assistant />
      <footer>
        <span>✳ Agent Prompts Hub</span>
        <span>Made for humans working with agents.</span>
        <a href="https://github.com/biwsantang/agent-prompts-spec">
          THE SPEC ↗
        </a>
      </footer>
    </>
  );
}
