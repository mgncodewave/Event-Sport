"use client";

import { ArrowRight, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { formatGabon, parseGabonNational } from "@/lib/phone";
import { messages } from "@/messages/fr";

const t = messages.auth;

type Step = "phone" | "code";

function errorFor(result: { error: { code: string; fields?: Record<string, string> }; offline?: boolean }): string {
  if (result.offline) return messages.errors.ERREUR_INTERNE;
  const { code, fields } = result.error;
  if (code === "TROP_DE_REQUETES") {
    const seconds = Number(fields?.retryAfterSeconds ?? 60);
    return t.tooMany(Math.max(1, Math.ceil(seconds / 60)));
  }
  if (fields?.phone === "pays_non_pris_en_charge") return t.countryNotAllowed;
  if (fields?.phone) return t.phoneInvalid;
  if (fields?.code === "format") return t.codeFormat;
  if (fields?.code) return t.codeInvalid;
  return messages.errors[code as keyof typeof messages.errors] ?? messages.errors.ERREUR_INTERNE;
}

/** S04: phone number, then 6-digit code (doc 01 M01-01, doc 09 §6.1). */
export function LoginForm({ next }: { next: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [info, setInfo] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
    else phoneRef.current?.focus();
  }, [step]);

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setError(undefined);
    setInfo(undefined);
    if (!parseGabonNational(phone)) {
      setError(t.phoneInvalid);
      return;
    }
    setPending(true);
    const result = await apiPost<{ resendAfterSeconds: number }>("/api/auth/otp", { phone });
    setPending(false);
    if (!result.ok) {
      setError(errorFor(result));
      return;
    }
    if (step === "code") setInfo(t.resent);
    setStep("code");
    setCode("");
    setResendIn(result.data.resendAfterSeconds);
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const clean = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean)) {
      setError(t.codeFormat);
      return;
    }
    setPending(true);
    const result = await apiPost<{ next: string }>("/api/auth/verify", { phone, code: clean });
    setPending(false);
    if (!result.ok) {
      setError(errorFor(result));
      setCode("");
      codeRef.current?.focus();
      return;
    }
    router.replace(next ?? result.data.next);
    router.refresh();
  }

  if (step === "phone") {
    return (
      <form method="post" onSubmit={sendCode} noValidate className="flex flex-col gap-5">
        <FormField label={t.phoneLabel} hint={t.phoneHint} error={error} required>
          {(field) => (
            <div className="flex items-stretch gap-2">
              <span
                className="flex min-h-13 items-center rounded-field border border-line bg-paper px-3 font-medium"
                aria-hidden
              >
                {t.phonePrefix}
              </span>
              <Input
                {...field}
                ref={phoneRef}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                icon={Smartphone}
                placeholder="62 12 34 56"
                maxLength={14}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-label={`${t.phoneLabel} (${t.phonePrefix})`}
              />
            </div>
          )}
        </FormField>
        <Button type="submit" block loading={pending}>
          {t.sendCode}
          <ArrowRight aria-hidden className="size-5" />
        </Button>
        <p className="text-sm text-muted">{t.terms}</p>
      </form>
    );
  }

  const e164 = parseGabonNational(phone);
  return (
    <form method="post" onSubmit={verify} noValidate className="flex flex-col gap-5">
      <p>
        {t.codeSentTo} <strong>{e164 ? formatGabon(e164) : phone}</strong>.{" "}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2"
          onClick={() => {
            setStep("phone");
            setError(undefined);
            setInfo(undefined);
          }}
        >
          {t.editPhone}
        </Button>
      </p>
      <FormField label={t.codeLabel} hint={t.codeHint} error={error} required>
        {(field) => (
          <Input
            {...field}
            ref={codeRef}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            className="text-center text-2xl tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        )}
      </FormField>
      <Button type="submit" block loading={pending}>
        {t.verify}
        <ArrowRight aria-hidden className="size-5" />
      </Button>
      <p className="text-center text-sm" aria-live="polite">
        {info ? <span className="mb-2 block font-medium text-green-ink">{info}</span> : null}
        {t.notReceived}{" "}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2"
          disabled={resendIn > 0 || pending}
          onClick={() => sendCode()}
        >
          {resendIn > 0 ? t.resendIn(resendIn) : t.resend}
        </Button>
      </p>
    </form>
  );
}
