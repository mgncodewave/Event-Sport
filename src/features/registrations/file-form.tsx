"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { AlertCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Textarea } from "@/components/ui/form-field";
import { sec_registration } from "@/messages/sections/registration";
import { submitRegistration, type SubmitResult } from "./actions";
import { withRetry } from "./retry";
import { HEALTH_MAX, type Intent } from "./schemas";
import { ONLINE_HOLD_MINUTES } from "./status";

const messages = { registration: sec_registration } as const;

const t = messages.registration.file;

export interface FileFormProps {
  registrationId: string;
  categoryId: string;
  isMinor: boolean;
  /** An expired file being resumed: same form, other wording on the button. */
  resuming: boolean;
  cashHoldHours: number;
  rules: { version: number; body: string } | null;
  /** Where to pick another category (the start screen of the event). */
  startHref: string;
  initial: { consentParticipation: boolean; consentImage: boolean; consentHealth: boolean; healthInfo: string };
  /** The rules were accepted before and have changed since: the person is told why the box is empty again. */
  rulesChanged: boolean;
}

/**
 * The checks before a seat is taken (RG-15, doc 09 §10): rules, parent's authorization for a minor, optional
 * photo consent, optional health note. The rules box always starts empty: acceptance is explicit at each reservation. Nothing here decides the
 * price or the category: the server recomputes both. The call is retried when the network drops it (the server
 * side is idempotent, so a retry after a lost answer is harmless).
 */
export function FileForm(props: FileFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const formId = useId();
  const [acceptRules, setAcceptRules] = useState(false);
  const [consentParticipation, setConsentParticipation] = useState(props.initial.consentParticipation);
  const [consentImage, setConsentImage] = useState(props.initial.consentImage);
  const [consentHealth, setConsentHealth] = useState(props.initial.consentHealth);
  const [healthInfo, setHealthInfo] = useState(props.initial.healthInfo);
  const [errors, setErrors] = useState<{ rules?: string; participation?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [offerAnotherCategory, setOfferAnotherCategory] = useState(false);
  const [retrying, setRetrying] = useState(false);

  function submit(intent: Intent) {
    const next: typeof errors = {};
    if (!acceptRules) next.rules = messages.registration.codes.REGLEMENT_REQUIS;
    if (props.isMinor && !consentParticipation) next.participation = messages.registration.codes.CONSENTEMENT_REQUIS;
    setErrors(next);
    setFailure(null);
    setOfferAnotherCategory(false);
    if (Object.keys(next).length > 0) return;

    startTransition(async () => {
      let result: SubmitResult;
      try {
        result = await withRetry(
          () =>
            submitRegistration({
              registrationId: props.registrationId,
              categoryId: props.categoryId,
              acceptRules,
              consentParticipation: props.isMinor && consentParticipation,
              consentImage,
              consentHealth: consentHealth && healthInfo.trim().length > 0,
              healthInfo: consentHealth ? healthInfo : "",
              intent,
            }),
          { onRetry: () => setRetrying(true) },
        );
      } catch {
        setRetrying(false);
        setFailure(messages.registration.errors.network);
        return;
      }
      setRetrying(false);
      if (!result.ok) {
        setFailure(result.message);
        setOfferAnotherCategory(result.code === "CATEGORIE_INVALIDE" || result.code === "PLACE_INDISPONIBLE");
        return;
      }
      // The page reads the file again and shows what the database now says (hold, countdown, amount).
      router.refresh();
    });
  }

  const cashLabel = props.cashHoldHours;
  return (
    <form
      aria-labelledby={`${formId}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        submit("online");
      }}
      className="flex flex-col gap-(--space-stack)"
    >
      <h2 id={`${formId}-title`} className="h-sub">
        {t.checks}
      </h2>

      <section aria-label={t.rulesLead} className="flex flex-col gap-3">
        {props.rules ? (
          <details className="rounded-field border border-line bg-surface p-4">
            <summary className="min-h-11 cursor-pointer py-2 font-medium">{t.rulesRead(props.rules.version)}</summary>
            <p className="mt-2 max-w-prose break-words whitespace-pre-line">{props.rules.body}</p>
          </details>
        ) : (
          <p className="text-muted">{t.rulesMissing}</p>
        )}
        {props.rulesChanged && (
          <p className="flex items-start gap-2 text-sm font-medium text-warning">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.acceptRulesAgain}
          </p>
        )}
        <Checkbox
          checked={acceptRules}
          onCheckedChange={(value) => setAcceptRules(value === true)}
          label={t.acceptRules}
          aria-invalid={errors.rules ? true : undefined}
          disabled={!props.rules}
        />
        {errors.rules && <FieldError>{errors.rules}</FieldError>}
      </section>

      {props.isMinor && (
        <section className="flex flex-col gap-2">
          <Checkbox
            checked={consentParticipation}
            onCheckedChange={(value) => setConsentParticipation(value === true)}
            label={t.consentParticipation}
            description={t.consentParticipationHint}
            aria-invalid={errors.participation ? true : undefined}
          />
          {errors.participation && <FieldError>{errors.participation}</FieldError>}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <Checkbox
          checked={consentImage}
          onCheckedChange={(value) => setConsentImage(value === true)}
          label={t.consentImage}
          description={t.consentImageHint}
        />
      </section>

      <section className="flex flex-col gap-3">
        <Checkbox
          checked={consentHealth}
          onCheckedChange={(value) => setConsentHealth(value === true)}
          label={t.consentHealth}
          description={t.consentHealthHint}
        />
        {consentHealth && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-health`} className="font-medium">
              {t.healthLabel}
            </label>
            <Textarea
              id={`${formId}-health`}
              value={healthInfo}
              maxLength={HEALTH_MAX}
              onChange={(event) => setHealthInfo(event.target.value)}
              aria-describedby={`${formId}-health-hint`}
            />
            <p id={`${formId}-health-hint`} className="text-sm text-muted">
              {t.healthHint} ({healthInfo.length}/{HEALTH_MAX})
            </p>
          </div>
        )}
      </section>

      <p className="flex items-start gap-2 text-sm text-muted">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t.consentsDraftNote}
      </p>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 sm:max-w-md">
          <Button type="submit" block loading={pending}>
            {props.resuming ? t.reserveAgain : t.reserveOnline}
          </Button>
          <p className="text-sm text-muted">{t.reserveOnlineHint(ONLINE_HOLD_MINUTES)}</p>
        </div>
        <div className="flex flex-col gap-1.5 sm:max-w-md">
          <Button type="button" variant="secondary" block disabled={pending} onClick={() => submit("cash")}>
            {t.reserveCash}
          </Button>
          <p className="text-sm text-muted">{t.reserveCashHint(cashLabel)}</p>
        </div>
        <p role="status" aria-live="polite" className="min-h-6 text-sm text-muted">
          {retrying ? t.retrying : pending ? t.working : ""}
        </p>
        {failure && (
          <p role="alert" className="flex items-start gap-2 font-medium text-danger">
            <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span>
              {failure}{" "}
              {offerAnotherCategory && (
                <Link href={props.startHref} className="underline">
                  {messages.registration.start.chooseAnother}
                </Link>
              )}
            </span>
          </p>
        )}
      </div>
    </form>
  );
}

function FieldError({ children }: { children: string }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-danger">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
