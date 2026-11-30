"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function Upload() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const raw = new FormData(form);
    const input = form.elements.namedItem("directory") as HTMLInputElement;
    const entries = Array.from(input.files ?? []);
    if (!entries.length) {
      setMessage("Select a package folder.");
      setBusy(false);
      return;
    }
    const roots = new Set(
      entries.map((file) => file.webkitRelativePath.split("/")[0]),
    );
    if (roots.size !== 1) {
      setMessage("Select exactly one package folder.");
      setBusy(false);
      return;
    }
    const root = entries[0].webkitRelativePath.split("/")[0];
    raw.set("name", root);
    raw.delete("directory");
    for (const entry of entries) {
      raw.append("paths", entry.webkitRelativePath.slice(root.length + 1));
      raw.append("files", entry);
    }
    try {
      const response = await fetch("/api/manage/packages", {
        method: "POST",
        body: raw,
      });
      const result = await response.json();
      if (response.ok) router.refresh();
      setMessage(
        response.ok
          ? `Saved ${result.name}.`
          : result.error || "Could not save package.",
      );
    } catch {
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="login-form" onSubmit={submit}>
      <label>
        Package folder
        <input
          type="file"
          name="directory"
          ref={(input) => {
            if (input) input.setAttribute("webkitdirectory", "");
          }}
          multiple
          required
        />
      </label>
      <label>
        Source
        <input
          name="source"
          required
          maxLength={500}
          placeholder="Repository URL or source description"
        />
      </label>
      <label>
        Visibility
        <select name="visibility" defaultValue="private">
          <option value="private">Private</option>
          <option value="public">Public</option>
        </select>
      </label>
      <button type="submit" disabled={busy}>
        {busy ? "Validating…" : "Save package"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
