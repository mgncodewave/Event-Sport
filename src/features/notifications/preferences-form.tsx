"use client";

import { useState } from "react";

export interface PreferenceRow {
  category: string;
  label: string;
  hint: string;
  critical: boolean;
  inApp: boolean;
  email: boolean;
}

/** Per-category switches. Security and money messages stay on (shown, not editable). */
export function PreferencesForm({ rows }: { rows: PreferenceRow[] }) {
  const [state, setState] = useState(rows);
  const [error, setError] = useState<string | null>(null);

  const change = async (category: string, patch: { inApp?: boolean; email?: boolean }) => {
    const current = state.find((r) => r.category === category);
    if (!current || current.critical) return;
    const next = { ...current, ...patch };
    setState((s) => s.map((r) => (r.category === category ? next : r)));
    const response = await fetch("/api/notifications/preferences", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category, inApp: next.inApp, email: next.email }),
    });
    if (!response.ok) {
      setState((s) => s.map((r) => (r.category === category ? current : r)));
      setError("Le réglage n'a pas pu être enregistré. Réessaie dans un instant.");
    } else setError(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {state.map((row) => (
          <li key={row.category} className="rounded-2xl border border-line p-4">
            <p className="font-semibold">{row.label}</p>
            <p className="text-sm text-muted">{row.hint}</p>
            <div className="mt-3 flex flex-wrap gap-5">
              <label className="inline-flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={row.inApp}
                  disabled={row.critical}
                  onChange={(e) => void change(row.category, { inApp: e.target.checked })}
                />
                Dans l&apos;application
              </label>
              <label className="inline-flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={row.email}
                  disabled={row.critical}
                  onChange={(e) => void change(row.category, { email: e.target.checked })}
                />
                Par e-mail
              </label>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
