"use client";

import { Button } from "@/components/ui/button";
import { sec_ui } from "@/messages/sections/ui";
import { sec_errors } from "@/messages/sections/errors";

const messages = { ui: sec_ui, errors: sec_errors } as const;

/** Last safety net of the app: a clear message and a way to try again (the error itself is logged by the server). */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-paper p-6">
      <div className="flex max-w-md flex-col items-start gap-4 rounded-card border border-line bg-surface p-6">
        <h1 className="h-section text-ink">{messages.ui.errorTitle}</h1>
        <p>{messages.errors.ERREUR_INTERNE}</p>
        <Button onClick={reset}>{messages.ui.retry}</Button>
      </div>
    </main>
  );
}
