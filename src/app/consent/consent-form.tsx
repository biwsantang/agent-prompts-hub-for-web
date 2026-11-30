"use client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";
import { useState } from "react";
const client = createAuthClient({ plugins: [oauthProviderClient()] });
export function ConsentForm() {
  const [error, setError] = useState("");
  async function decide(accept: boolean) {
    const result = await client.oauth2.consent({ accept });
    if (result.error)
      setError("Could not complete authorization. Restart the connection.");
  }
  return (
    <div>
      <button type="button" onClick={() => decide(true)}>
        Allow
      </button>
      <button type="button" onClick={() => decide(false)}>
        Deny
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
