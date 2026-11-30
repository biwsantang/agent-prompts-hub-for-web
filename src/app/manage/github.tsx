"use client";
import { GithubToken } from "./github-token";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function GithubImport() {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/manage/github", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      const data = await response.json();
      setNotice(
        response.ok ? `Imported ${data.name}.` : data.error || "Import failed.",
      );
      if (response.ok) router.refresh();
    } catch {
      setNotice("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Import from GitHub</h2>
      <p>
        Specify a repository, a full commit SHA and the folder containing
        PROMPT.md. Add a token below for private repositories.
      </p>
      <GithubToken />
      <form className="login-form" onSubmit={submit}>
        <label>
          Owner
          <input name="owner" required />
        </label>
        <label>
          Repository
          <input name="repo" required />
        </label>
        <label>
          Commit SHA
          <input name="commit" minLength={40} maxLength={40} required />
        </label>
        <label>
          Package folder
          <input name="path" required placeholder="prompts/example" />
        </label>
        <input type="hidden" name="visibility" value="private" />
        <button type="submit" disabled={busy}>
          {busy ? "Importing…" : "Import repository package"}
        </button>
        <p role="status">{notice}</p>
      </form>
    </section>
  );
}
