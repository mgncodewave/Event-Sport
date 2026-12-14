"use client";

import { Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { messages } from "@/messages/fr";

const t = messages.staff.account;

/** Asks for a new address. The old one stays in use until the link sent to the new one is opened. */
export function EmailChangeForm() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error" | "recent">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    setState("sending");
    const result = await apiPost("/api/auth/staff/email", { email });
    if (result.ok) return setState("sent");
    setState(!result.offline && result.error.code === "REAUTHENTIFICATION_REQUISE" ? "recent" : "error");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <FormField label={t.emailNew} hint={t.emailHint} required>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" icon={Mail} />}
      </FormField>
      {state === "sent" && (
        <p role="status" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
          {t.emailSent}
        </p>
      )}
      {state === "recent" && <p role="alert">{t.emailRecent}</p>}
      {state === "error" && <p role="alert">{messages.errors.ERREUR_INTERNE}</p>}
      <Button type="submit" loading={state === "sending"}>
        {t.emailSubmit}
      </Button>
    </form>
  );
}
