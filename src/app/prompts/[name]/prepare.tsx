"use client";
import { useState } from "react";
export function Prepare({
  name,
  args,
}: {
  name: string;
  args: Array<{ name: string; description: string }>;
}) {
  const [output, setOutput] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      args.map((arg) => [arg.name, String(form.get(arg.name) ?? "")]),
    );
    try {
      const response = await fetch(
        `/api/v1/prompts/${encodeURIComponent(name)}/render`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(values),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error || "Unable to prepare prompt.");
        return;
      }
      setOutput(result.text);
    } catch {
      setNotice("Unable to reach the server.");
    }
  }
  return (
    <section className="document">
      <h2>Prepare this prompt</h2>
      <form className="login-form" onSubmit={submit}>
        {args.map((arg) => (
          <label key={arg.name}>
            {arg.name}
            <input name={arg.name} aria-describedby={`help-${arg.name}`} />
            <small id={`help-${arg.name}`}>{arg.description}</small>
          </label>
        ))}
        <button type="submit">Prepare prompt</button>
      </form>
      {output && (
        <>
          <label htmlFor="prepared">Prepared prompt</label>
          <textarea
            id="prepared"
            readOnly
            value={output}
            rows={12}
            style={{ width: "100%" }}
          />
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(output);
                setNotice("Copied to clipboard.");
              } catch {
                setNotice("Copy failed. Select the prepared text to copy it.");
              }
            }}
          >
            Copy prompt
          </button>
        </>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
