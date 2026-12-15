"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { formatDay } from "@/lib/dates";
import { sec_phoneChange } from "@/messages/sections/phoneChange";
import { sec_errors } from "@/messages/sections/errors";
import { sec_auth } from "@/messages/sections/auth";

const messages = { phoneChange: sec_phoneChange, errors: sec_errors, auth: sec_auth } as const;

const t = messages.phoneChange;
type Step = "new" | "old" | "confirmNew" | "done";

function readError(fields: Record<string, string> | undefined, code: string): string {
  if (code === "TROP_DE_REQUETES") return messages.errors.TROP_DE_REQUETES;
  if (fields?.phone === "same") return t.samePhone;
  if (fields?.phone === "unavailable") return t.unavailable;
  if (fields?.phone === "pays_non_pris_en_charge") return messages.auth.countryNotAllowed;
  if (fields?.phone) return messages.auth.phoneInvalid;
  if (fields?.code === "format") return messages.auth.codeFormat;
  if (fields?.code) return messages.auth.codeInvalid;
  return messages.errors.ERREUR_INTERNE;
}

/** Phone change: new number, code on the old number, code on the new number (doc 09 §6.1). */
export function PhoneChangeForm() {
  const [step, setStep] = useState<Step>("new");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(undefined);
    setPending(true);
    const call =
      step === "new"
        ? apiPost("/api/account/phone/start", { phone: String(data.get("phone") ?? "") })
        : step === "old"
          ? apiPost("/api/account/phone/confirm-old", { code: String(data.get("code") ?? "") })
          : apiPost<{ status: "applied" | "scheduled"; effectiveAt: string }>("/api/account/phone/confirm-new", {
              code: String(data.get("code") ?? ""),
            });
    const result = await call;
    setPending(false);
    if (!result.ok) return setError(readError(result.error.fields, result.error.code));
    if (step === "new") setStep("old");
    else if (step === "old") setStep("confirmNew");
    else {
      const outcome = result.data as { status: "applied" | "scheduled"; effectiveAt: string };
      setDone(outcome.status === "applied" ? t.applied : t.scheduled(formatDay(new Date(outcome.effectiveAt))));
      setStep("done");
    }
  }

  if (step === "done") {
    return (
      <p role="status" className="font-medium text-green-ink">
        {done}
      </p>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-5" noValidate key={step}>
      {step === "new" ? (
        <FormField label={t.newPhone} hint={messages.auth.phoneHint.split(".")[0]} error={error} required>
          {(p) => <Input {...p} name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" autoFocus />}
        </FormField>
      ) : (
        <FormField label={step === "old" ? t.oldCode : t.newCode} hint={messages.auth.codeHint} error={error} required>
          {(p) => (
            <Input
              {...p}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              className="text-center text-2xl tracking-[0.5em]"
            />
          )}
        </FormField>
      )}
      <Button type="submit" loading={pending}>
        {step === "new" ? t.start : t.confirm}
      </Button>
    </form>
  );
}
