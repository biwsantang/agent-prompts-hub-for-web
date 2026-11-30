"use client";
import { useState } from "react";
import type { Settings } from "@/lib/settings";

export function SettingsPanel({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  const [message, setMessage] = useState("");
  async function update(
    key: keyof Settings,
    value: boolean | string | number | null,
  ) {
    setMessage("");
    const response = await fetch("/api/manage/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [key]: value }),
    });
    if (!response.ok) {
      setMessage("Could not update settings.");
      return;
    }
    setSettings(await response.json());
    setMessage("Settings saved.");
  }
  return (
    <section>
      <h2>Integration settings</h2>
      <p>
        Deployment-controlled settings are locked; changing a secret requires a
        deployment update.
      </p>
      <label>
        <input
          type="checkbox"
          checked={settings.assistantEnabled.value}
          disabled={settings.assistantEnabled.locked}
          onChange={(event) => update("assistantEnabled", event.target.checked)}
        />{" "}
        Assistant enabled ({settings.assistantEnabled.source})
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.githubImportEnabled.value}
          disabled={settings.githubImportEnabled.locked}
          onChange={(event) =>
            update("githubImportEnabled", event.target.checked)
          }
        />{" "}
        GitHub import enabled ({settings.githubImportEnabled.source})
      </label>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(
            new FormData(event.currentTarget).get("model") || "",
          ).trim();
          void update("assistantModel", value || null);
        }}
      >
        <label>
          Assistant model ({settings.assistantModel.source}){" "}
          <input
            name="model"
            key={settings.assistantModel.value}
            defaultValue={settings.assistantModel.value}
            disabled={settings.assistantModel.locked}
            maxLength={128}
          />
        </label>
        <button type="submit" disabled={settings.assistantModel.locked}>
          Save model
        </button>
      </form>
      {(
        [
          ["maxPackageBytes", "Maximum package size (bytes)"],
          ["maxTokenTtlSeconds", "Maximum token lifetime (seconds)"],
        ] as const
      ).map(([key, label]) => (
        <form
          key={key}
          onSubmit={(event) => {
            event.preventDefault();
            const raw = String(
              new FormData(event.currentTarget).get("limit") || "",
            );
            void update(key, raw ? Number(raw) : null);
          }}
        >
          <label>
            {label} ({settings[key].source}; maximum {settings[key].ceiling}){" "}
            <input
              name="limit"
              type="number"
              min="1"
              max={settings[key].ceiling}
              key={settings[key].value}
              defaultValue={settings[key].value}
            />
          </label>
          <button type="submit">Save limit</button>
        </form>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
