"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function Remove({ name }: { name: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <span>
      <button
        type="button"
        onClick={async () => {
          if (
            !window.confirm(
              `Archive ${name}? It will no longer be visible in the catalog.`,
            )
          )
            return;
          const response = await fetch(
            `/api/manage/packages/${encodeURIComponent(name)}`,
            { method: "DELETE" },
          );
          if (response.ok) router.refresh();
          else setError("Could not archive package.");
        }}
      >
        Archive
      </button>
      {error && <span role="alert">{error}</span>}
    </span>
  );
}
