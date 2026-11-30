"use client";
import { useState } from "react";
export function Tokens() {
  const [tokens, setTokens] = useState<
    Array<{
      id: string;
      name: string;
      scopes: string[];
      import_prefix: string | null;
      revoked_at: string | null;
      expires_at: string;
    }>
  >([]);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  async function load() {
    const response = await fetch("/api/manage/tokens");
    if (response.ok) setTokens((await response.json()).tokens);
    else setError("Could not load tokens.");
  }
  return (
    <section>
      <h2>Client tokens</h2>
      <p>
        Tokens are shown only once. Keep them in your client’s secret store.
      </p>
      <form
        className="login-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setSecret("");
          setError("");
          const form = new FormData(event.currentTarget);
          const scopes = form.getAll("scope");
          const response = await fetch("/api/manage/tokens", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name: form.get("name"),
              expiresAt: form.get("expiresAt"),
              scopes,
              importPrefix: form.get("importPrefix"),
            }),
          });
          if (response.ok) {
            setSecret((await response.json()).token);
            await load();
          } else setError("Could not create token.");
        }}
      >
        <label>
          Name
          <input name="name" maxLength={100} required />
        </label>
        <label>
          Import name prefix (optional)
          <input name="importPrefix" placeholder="team-" />
        </label>
        <label>
          Expiry
          <input name="expiresAt" type="date" required />
        </label>
        <label>
          <input name="scope" type="checkbox" value="packages:read" />
          Read packages
        </label>
        <label>
          <input name="scope" type="checkbox" value="packages:import" />
          Import packages
        </label>
        <button type="submit">Create token</button>
      </form>
      {secret && (
        <p role="status">
          Copy this token now: <code>{secret}</code>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={load}>
        Refresh tokens
      </button>
      <ul>
        {tokens.map((token) => (
          <li key={token.id}>
            {token.name} · {token.scopes.join(", ")} ·{" "}
            {token.revoked_at ? "revoked" : `expires ${token.expires_at}`}{" "}
            {!token.revoked_at && (
              <button
                type="button"
                onClick={async () => {
                  const response = await fetch(
                    `/api/manage/tokens/${token.id}`,
                    { method: "DELETE" },
                  );
                  if (response.ok) await load();
                  else setError("Could not revoke token.");
                }}
              >
                Revoke
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
