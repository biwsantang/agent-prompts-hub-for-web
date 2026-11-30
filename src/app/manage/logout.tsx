"use client";
import { createAuthClient } from "better-auth/react";
export function Logout() {
  return (
    <button
      type="button"
      onClick={async () => {
        await createAuthClient().signOut();
        window.location.assign("/login");
      }}
    >
      Sign out
    </button>
  );
}
