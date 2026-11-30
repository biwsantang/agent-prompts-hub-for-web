"use client";
import { useState } from "react";
export function SearchStatus() {
  const [status, setStatus] = useState("");
  return (
    <section>
      <h2>Search indexing</h2>
      <button
        type="button"
        onClick={async () => {
          try {
            const response = await fetch("/api/manage/search-status");
            const data = await response.json();
            setStatus(
              !response.ok
                ? "Search configuration is invalid."
                : !data.enabled
                  ? "Semantic search is disabled; keyword search remains available."
                  : `${data.provider} · ${data.model} · ${data.pending} pending · ${data.failed} failed. Keyword search remains available during indexing.`,
            );
          } catch {
            setStatus("Could not load search status.");
          }
        }}
      >
        Check indexing status
      </button>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
