"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function Restore({
  name,
  revision,
  visibility,
}: {
  name: string;
  revision: string;
  visibility: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <span>
      <button
        type="button"
        onClick={async () => {
          if (
            !window.confirm(
              `Restore this ${visibility} revision of ${name}? It will become visible according to that visibility.`,
            )
          )
            return;
          const response = await fetch(
            `/api/manage/packages/${encodeURIComponent(name)}/revisions/${encodeURIComponent(revision)}/restore`,
            { method: "POST" },
          );
          if (response.ok) router.refresh();
          else setError("Could not restore revision.");
        }}
      >
        Restore
      </button>
      {error && <span role="alert">{error}</span>}
    </span>
  );
}
