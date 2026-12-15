"use client";

import { ArrowRight, Mail, MessageSquareText, Smartphone, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatGabon, parseGabonNational } from "@/lib/phone";
import { sec_auth } from "@/messages/sections/auth";
import { sec_errors } from "@/messages/sections/errors";

const messages = { auth: sec_auth, errors: sec_errors } as const;

const t = messages.auth;

type Step = "identifier" | "code";
export type LoginMode = "signup" | "login";
type Method = "phone" | "email";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function errorFor(result: { error: { code: string; fields?: Record<string, string> }; offline?: boolean }): string {
  if (result.offline) return messages.errors.ERREUR_INTERNE;
  const { code, fields } = result.error;
  if (code === "TROP_DE_REQUETES") {
    const seconds = Number(fields?.retryAfterSeconds ?? 60);
    return t.tooMany(Math.max(1, Math.ceil(seconds / 60)));
  }
  if (fields?.phone === "pays_non_pris_en_charge") return t.countryNotAllowed;
  if (fields?.phone === "indisponible") return t.phoneOff;
  if (fields?.phone) return t.phoneInvalid;
  if (fields?.email) return t.emailInvalid;
  if (fields?.code === "format") return t.codeFormat;
  if (fields?.code) return t.codeInvalid;
  return messages.errors[code as keyof typeof messages.errors] ?? messages.errors.ERREUR_INTERNE;
}

/**
 * Two-choice control built on native radio buttons (keyboard arrows, screen readers, no script needed for
 * semantics). Each option is a 48 px pill; the selected one is filled, with a check of colour AND weight.
 */
function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon: ReactNode }[];
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-muted">{label}</legend>
      <div className="grid grid-cols-2 gap-1 rounded-full border border-line bg-paper p-1">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-center text-sm leading-tight transition-colors",
                "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral",
                checked ? "bg-ink font-bold text-paper shadow-soft-sm" : "font-medium text-ink hover:bg-surface",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span aria-hidden className="shrink-0">
                {option.icon}
              </span>
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * S04: sign up or sign in with a phone number (code by SMS) or an e-mail address (code by e-mail), then the 6-digit
 * code (doc 01 M01-01, doc 09 §6.1). Signing up and signing in are the same flow: the code proves the person owns the
 * identifier, then the account is opened, or created if it did not exist. The screen never says beforehand whether an
 * account exists (no enumeration); the "M'inscrire / Me connecter" choice only adapts the wording.
 */
export function LoginForm({
  next,
  initialMode = "login",
  phoneLogin = false,
}: {
  next: string | null;
  initialMode?: LoginMode;
  /** SMS sign-in is offered only where the platform enables it (see server/auth/phone-login). */
  phoneLogin?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [method, setMethod] = useState<Method>(phoneLogin ? "phone" : "email");
  const [step, setStep] = useState<Step>("identifier");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [info, setInfo] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    // No focus jump on page load (a screen reader starts at the top); after an action, focus follows the step.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (step === "code") codeRef.current?.focus();
    else identifierRef.current?.focus();
  }, [step, method]);

  const identifier = method === "phone" ? { phone } : { email: email.trim() };

  function chooseMethod(value: Method) {
    setMethod(value);
    setError(undefined);
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setError(undefined);
    setInfo(undefined);
    if (method === "phone" && !parseGabonNational(phone)) return setError(t.phoneInvalid);
    if (method === "email" && !EMAIL_PATTERN.test(email.trim())) return setError(t.emailInvalid);
    setPending(true);
    const result = await apiPost<{ resendAfterSeconds: number }>("/api/auth/otp", identifier);
    setPending(false);
    if (!result.ok) return setError(errorFor(result));
    if (step === "code") setInfo(t.resent);
    setStep("code");
    setCode("");
    setResendIn(result.data.resendAfterSeconds);
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const clean = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean)) return setError(t.codeFormat);
    setPending(true);
    const result = await apiPost<{ next: string; returning: boolean }>("/api/auth/verify", {
      ...identifier,
      code: clean,
    });
    setPending(false);
    if (!result.ok) {
      setError(errorFor(result));
      setCode("");
      codeRef.current?.focus();
      return;
    }
    // A new account always completes its identity first; a returning one goes where it was heading.
    const firstStop = next ? `${result.data.next}&suite=${encodeURIComponent(next)}` : result.data.next;
    router.replace(result.data.returning ? (next ?? result.data.next) : firstStop);
    router.refresh();
  }

  if (step === "identifier") {
    return (
      <form method="post" onSubmit={sendCode} noValidate className="flex flex-col gap-5">
        <Segmented<LoginMode>
          label={t.modeLabel}
          value={mode}
          onChange={setMode}
          options={[
            { value: "signup", label: t.modes.signup, icon: <UserPlus className="size-4" /> },
            { value: "login", label: t.modes.login, icon: <UserRound className="size-4" /> },
          ]}
        />
        {phoneLogin && (
          <Segmented<Method>
            label={t.methodLabel}
            value={method}
            onChange={chooseMethod}
            options={[
              { value: "phone", label: t.methods.phone, icon: <MessageSquareText className="size-4" /> },
              { value: "email", label: t.methods.email, icon: <Mail className="size-4" /> },
            ]}
          />
        )}

        {method === "phone" ? (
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
                  ref={identifierRef}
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
        ) : (
          <FormField label={t.emailLabel} hint={t.emailHint} error={error} required>
            {(field) => (
              <Input
                {...field}
                ref={identifierRef}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                icon={Mail}
                placeholder="nom@exemple.com"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </FormField>
        )}

        <Button type="submit" block loading={pending}>
          {mode === "signup" ? t.createAccount : t.sendCode}
          <ArrowRight aria-hidden className="size-5" />
        </Button>
        <div className="flex flex-col gap-1 text-sm text-muted">
          {mode === "login" && <p>{t.oneFlow}</p>}
          {/* Shown in both modes: the same code can create the account (terms accepted at that moment). */}
          <p>{t.terms}</p>
        </div>
        <p className="border-t border-line pt-4 text-center text-sm">
          {mode === "signup" ? t.toLogin.question : t.toSignup.question}{" "}
          <button
            type="button"
            onClick={() => setMode(mode === "signup" ? "login" : "signup")}
            className="inline-flex min-h-11 items-center px-1 font-bold text-forest underline underline-offset-4"
          >
            {mode === "signup" ? t.toLogin.link : t.toSignup.link}
          </button>
        </p>
      </form>
    );
  }

  const e164 = method === "phone" ? parseGabonNational(phone) : null;
  const shown = method === "phone" ? (e164 ? formatGabon(e164) : phone) : email.trim();
  return (
    <form method="post" onSubmit={verify} noValidate className="flex flex-col gap-5">
      <p className="break-words">
        {t.codeSentTo} <strong>{shown}</strong>.{" "}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2"
          onClick={() => {
            setStep("identifier");
            setError(undefined);
            setInfo(undefined);
          }}
        >
          {method === "phone" ? t.editPhone : t.editEmail}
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
        {method === "email" && <span className="mb-1 block text-muted">{t.checkSpam}</span>}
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
