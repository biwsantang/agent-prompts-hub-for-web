"use client";
import { useCallback, useEffect, useState } from "react";
export function GithubToken() {
  const [configured, setConfigured] = useState(false);
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    const response = await fetch("/api/manage/github-token", {
      cache: "no-store",
    });
    if (response.ok) setConfigured((await response.json()).configured);
    else setNotice("Could not load token status.");
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return (
    <section>
      <h3>GitHub token</h3>
      <p>
        {configured
          ? "A token is saved."
          : "No token is saved. Public repositories can still be imported."}{" "}
        Use a fine-grained token with read access only to the repositories you
        need.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const token = String(new FormData(form).get("token") || "");
          try {
            const response = await fetch("/api/manage/github-token", {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ token }),
            });
            if (!response.ok) throw new Error("save failed");
            form.reset();
            setNotice("Token saved. It cannot be viewed again.");
            await refresh();
          } catch {
            setNotice("Could not save token.");
          }
        }}
      >
        <label>
          GitHub token{" "}
          <input
            name="token"
            type="password"
            required
            autoComplete="off"
            maxLength={1024}
          />
        </label>
        <button type="submit">
          {configured ? "Replace token" : "Save token"}
        </button>
      </form>
      {configured && (
        <button
          type="button"
          onClick={async () => {
            const response = await fetch("/api/manage/github-token", {
              method: "DELETE",
            });
            if (response.ok) {
              setNotice(
                "Token removed from the Hub. Revoke it on GitHub if no longer needed.",
              );
              await refresh();
            } else setNotice("Could not remove token.");
          }}
        >
          Remove token
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
