"use client";
import { Button } from "@ui-sdk/react/button";
import { createAuthClient } from "better-auth/react";
import { useState } from "react";
const client = createAuthClient();
export function LoginForm() {
  const [error, setError] = useState("");
  async function submit(form: FormData) {
    setError("");
    const result = await client.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (result.error) setError("Could not sign in. Check your credentials.");
    else window.location.assign("/");
  }
  return (
    <form action={submit} className="login-form">
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button type="submit">Sign in</Button>
    </form>
  );
}
