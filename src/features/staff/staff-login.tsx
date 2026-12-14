"use client";

import { ArrowRight, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, PasswordInput } from "@/components/ui/form-field";
import { apiPost, type ApiResult } from "@/lib/api/client";
import { messages } from "@/messages/fr";
import { RecoveryCodesPanel } from "./recovery-codes-panel";

const t = messages.staff;
type Step = "password" | "enroll" | "verify" | "recover" | "codes";

function message(result: Extract<ApiResult<unknown>, { ok: false }>, fallback: string): string {
  if (result.offline) return messages.errors.ERREUR_INTERNE;
  if (result.error.code === "TROP_DE_REQUETES") return messages.errors.TROP_DE_REQUETES;
  if (result.error.code === "INTERDIT") return t.notStaff;
  return fallback;
}

/** Staff sign-in: e-mail + password, then TOTP (enrol on first use), recovery codes (doc 09 §6.2). */
export function StaffLogin({ initialStep, next }: { initialStep: "password" | "verify"; next: string }) {
  const [step, setStep] = useState<Step>(initialStep);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [pending, setPending] = useState(false);
  const [enrolment, setEnrolment] = useState<{ qrCode: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);

  useEffect(() => {
    if (step !== "enroll" || enrolment) return;
    void apiPost<{ qrCode: string; secret: string }>("/api/auth/mfa/enroll", {}).then((result) => {
      if (result.ok) setEnrolment(result.data);
      else setError(messages.errors.ERREUR_INTERNE);
    });
  }, [step, enrolment]);

  const go = (target: string) => window.location.assign(target);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(undefined);
    setPending(true);
    const result = await apiPost<{ step: "enroll" | "verify" | "email" }>("/api/auth/staff/password", {
      email: String(data.get("email") ?? ""),
      password: String(data.get("password") ?? ""),
    });
    setPending(false);
    if (!result.ok) return setError(message(result, t.badCredentials));
    if (result.data.step === "email") {
      setInfo(t.emailLinkSent);
      return;
    }
    setInfo(undefined);
    setStep(result.data.step);
  }

  async function submitTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").replace(/\s/g, "");
    setError(undefined);
    setPending(true);
    const result = await apiPost<{ recoveryCodes: string[] | null }>("/api/auth/mfa/verify", { code });
    setPending(false);
    if (!result.ok) return setError(message(result, t.totpInvalid));
    if (result.data.recoveryCodes) {
      setCodes(result.data.recoveryCodes);
      setStep("codes");
    } else go(next);
  }

  async function submitRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    setError(undefined);
    setPending(true);
    const result = await apiPost("/api/auth/mfa/recover", { code });
    setPending(false);
    if (!result.ok) return setError(message(result, t.recoveryInvalid));
    setInfo(t.recoveryUsed);
    setEnrolment(null);
    setStep("enroll");
  }

  if (step === "codes") return <RecoveryCodesPanel codes={codes} onDone={() => go(next)} />;

  if (step === "password") {
    return (
      <form method="post" onSubmit={submitPassword} className="flex flex-col gap-5" noValidate>
        {info && (
          <p role="status" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
            {info}
          </p>
        )}
        <FormField label={t.email} required>
          {(p) => <Input {...p} name="email" type="email" autoComplete="username" icon={Mail} />}
        </FormField>
        <FormField label={t.password} error={error} required>
          {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" />}
        </FormField>
        <Button type="submit" block loading={pending}>
          {t.signIn}
          <ArrowRight aria-hidden className="size-5" />
        </Button>
      </form>
    );
  }

  if (step === "recover") {
    return (
      <form method="post" onSubmit={submitRecovery} className="flex flex-col gap-5" noValidate>
        <FormField label={t.recoveryLabel} hint={t.recoveryHint} error={error} required>
          {(p) => <Input {...p} name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} />}
        </FormField>
        <Button type="submit" block loading={pending}>
          {t.verify}
          <ArrowRight aria-hidden className="size-5" />
        </Button>
        <Button type="button" variant="ghost" onClick={() => (setError(undefined), setStep("verify"))}>
          {t.backToTotp}
        </Button>
      </form>
    );
  }

  return (
    <form method="post" onSubmit={submitTotp} className="flex flex-col gap-5" noValidate>
      {info && (
        <p role="status" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
          {info}
        </p>
      )}
      {step === "enroll" && (
        <div className="flex flex-col gap-3">
          <h2 className="h-sub">{t.enrollTitle}</h2>
          <p>{t.enrollLead}</p>
          {enrolment ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI from Supabase, not a remote image */}
              <img
                src={enrolment.qrCode}
                alt={t.qrAlt}
                width={200}
                height={200}
                className="self-center rounded-lg bg-surface p-2"
              />
              <p className="text-sm">
                {t.enrollSecret} <code className="font-mono break-all select-all">{enrolment.secret}</code>
              </p>
            </>
          ) : (
            <div aria-hidden className="size-[200px] animate-pulse self-center rounded-lg bg-neutral-bg" />
          )}
        </div>
      )}
      <FormField label={t.totpLabel} hint={t.totpHint} error={error} required>
        {(p) => (
          <Input
            {...p}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-center text-2xl tracking-[0.5em]"
          />
        )}
      </FormField>
      <Button type="submit" block loading={pending}>
        {t.verify}
        <ArrowRight aria-hidden className="size-5" />
      </Button>
      {step === "verify" && (
        <Button type="button" variant="ghost" onClick={() => (setError(undefined), setStep("recover"))}>
          {t.useRecovery}
        </Button>
      )}
    </form>
  );
}
