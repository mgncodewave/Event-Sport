"use client";

import { ArrowRight, CheckCircle2, Mail, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_staff } from "@/messages/sections/staff";
import { sec_errors } from "@/messages/sections/errors";
import { PENDING_EMAIL_KEY } from "./organizer-signup";

const messages = { staff: sec_staff, errors: sec_errors } as const;

const t = messages.staff.emailCheck;
const WAIT_SECONDS = 60;

export interface EmailCheckProps {
  signedIn: boolean;
  email: string | null;
  verified: boolean;
  pendingEmail: string | null;
  graceUntil: string | null;
  staff: boolean;
  state: "invalide" | "verifie" | "change" | null;
}

/** E3: "check your e-mail" screen. Resend with a countdown (the server limits too), fix the address, then continue. */
export function EmailCheck(props: EmailCheckProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const [wait, setWait] = useState(props.verified ? 0 : WAIT_SECONDS);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<"resend" | "change" | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setTyped(sessionStorage.getItem(PENDING_EMAIL_KEY));
      } catch {
        setTyped(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const address = props.email ?? typed;

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = props.signedIn ? undefined : String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setError(undefined);
    setPending("resend");
    const result = await apiPost("/api/auth/email/renvoyer", email ? { email } : {});
    setPending(null);
    if (!result.ok) {
      return setError(
        !result.offline && result.error.code === "TROP_DE_REQUETES" ? messages.errors.TROP_DE_REQUETES : t.error,
      );
    }
    setNotice(t.resent);
    setWait(WAIT_SECONDS);
  }

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("newEmail") ?? "").trim();
    setError(undefined);
    setPending("change");
    const result = await apiPost("/api/auth/email/changer", { email });
    setPending(null);
    if (!result.ok) {
      if (result.offline) return setError(t.error);
      if (result.error.code === "REAUTHENTIFICATION_REQUISE") return setError(t.reauth);
      if (result.error.code === "TROP_DE_REQUETES") return setError(messages.errors.TROP_DE_REQUETES);
      return setError(messages.staff.organizerSignup.errors.email);
    }
    setNotice(t.changeSent);
    setWait(WAIT_SECONDS);
  }

  const verifiedBlock = (
    <div className="flex flex-col gap-4">
      <p role="status" className="flex items-center gap-2 text-lg font-bold">
        <CheckCircle2 aria-hidden className="size-6 shrink-0 text-green" />
        {props.state === "verifie" ? t.verifiedNow : props.state === "invalide" ? t.linkAlreadyUsed : t.verified}
      </p>
      {props.state === "change" && <p>{t.changed}</p>}
      {props.staff ? (
        <Button asChild block>
          <a href="/staff/connexion?raison=email_verifie">
            {t.continue}
            <ArrowRight aria-hidden className="size-5" />
          </a>
        </Button>
      ) : (
        <p>{t.pendingApplication}</p>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <p role="status" className="rounded-field bg-green-bg px-4 py-3 text-green-ink">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-field bg-danger-bg px-4 py-3 font-medium text-danger">
          {error}
        </p>
      )}
      {props.state === "invalide" && !props.verified && (
        <p role="alert" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
          {t.linkInvalid}
        </p>
      )}
      {props.graceUntil && !props.verified && <p className="text-sm">{t.grace(props.graceUntil)}</p>}

      {props.verified ? (
        verifiedBlock
      ) : (
        <>
          <div>
            <p>{address ? t.sentTo : t.sentToUnknown}</p>
            {address && <p className="mt-1 text-lg font-bold break-all">{address}</p>}
          </div>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            {t.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <form onSubmit={resend} className="flex flex-col gap-4" noValidate>
            {!props.signedIn && (
              <FormField label={t.emailLabel} required>
                {(p) => (
                  <Input
                    {...p}
                    name="email"
                    type="email"
                    autoComplete="email"
                    defaultValue={typed ?? ""}
                    key={typed ?? ""}
                    icon={Mail}
                  />
                )}
              </FormField>
            )}
            <Button type="submit" variant="secondary" block disabled={wait > 0} loading={pending === "resend"}>
              <RefreshCw aria-hidden className="size-5" />
              {wait > 0 ? t.resendIn(wait) : t.resend}
            </Button>
          </form>
        </>
      )}

      {props.signedIn && (
        <section aria-labelledby="change-title" className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 id="change-title" className="h-sub">
            {props.verified ? t.changeTitle : t.change}
          </h2>
          <p className="text-sm text-muted">{t.changeLead}</p>
          {props.pendingEmail && <p className="text-sm font-medium">{t.pendingChange(props.pendingEmail)}</p>}
          <form onSubmit={change} className="flex flex-col gap-4" noValidate>
            <FormField label={t.newEmail} required>
              {(p) => <Input {...p} name="newEmail" type="email" autoComplete="email" maxLength={254} icon={Mail} />}
            </FormField>
            <Button type="submit" variant="secondary" block loading={pending === "change"}>
              {t.changeSubmit}
            </Button>
          </form>
        </section>
      )}
      {!props.signedIn && !props.verified && (
        <p className="text-sm">
          {t.changeSignup}{" "}
          <a href="/organisateur/inscription" className="font-semibold underline">
            {t.changeSignupLink}
          </a>
        </p>
      )}
    </div>
  );
}
