"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { sec_events } from "@/messages/sections/events";
import { saveCategories, saveInfo, saveRules } from "./actions";
import { EventPreview, previewFromValues } from "./preview";
import { categoriesSchema, fieldErrors, infoSchema, rulesSchema } from "./schemas";
import { StepCategories, StepDocuments, StepInfo } from "./steps";
import type { EventStatus, RegistrationState } from "./status";
import type { CategoriesValues, InfoValues, RulesValues } from "./types";
import { useAutosave, type SaveState } from "./use-autosave";

const messages = { events: sec_events } as const;

const t = messages.events.wizard;
type Step = 1 | 2 | 3;

export interface WizardInitial {
  info: InfoValues;
  categories: CategoriesValues;
  rules: RulesValues;
  rulesVersion: number | null;
}

/** Gives rows created during a save their database id, matched by position in the list that was sent. */
function attachIds<T extends { key: string; id?: string }>(current: T[], sent: T[], saved: { id: string }[]): T[] {
  const byKey = new Map(sent.map((row, index) => [row.key, saved[index]?.id]));
  return current.map((row) => (row.id ? row : { ...row, id: byKey.get(row.key) ?? row.id }));
}

const validator =
  <T,>(schema: { safeParse: (v: T) => { success: true } | { success: false; error: import("zod").ZodError } }) =>
  (value: T) => {
    const result = schema.safeParse(value);
    return result.success ? null : fieldErrors(result.error);
  };

/** Worst state wins: an error must never be hidden by another section that saved fine. */
function overall(states: SaveState[]): SaveState {
  for (const state of ["error", "invalid", "saving", "saved"] as const) if (states.includes(state)) return state;
  return "idle";
}

function SaveIndicator({ state, failure }: { state: SaveState; failure?: string }) {
  const bad = state === "invalid" || state === "error";
  const Icon = state === "saving" ? Loader2 : bad ? AlertCircle : CheckCircle2;
  return (
    <p
      role={bad ? "alert" : "status"}
      aria-live={bad ? "assertive" : "polite"}
      className={`flex items-center gap-2 text-sm ${bad ? "font-medium text-danger" : "text-muted"}`}
    >
      <Icon aria-hidden className={`size-4 shrink-0 ${state === "saving" ? "animate-spin" : ""}`} />
      {state === "error" && failure ? failure : t.saveState[state]}
    </p>
  );
}

/** S20: three steps, automatic draft saving, live preview of the public page. */
export function EventWizard({
  eventId,
  status,
  registration,
  initial,
  initialStep,
}: {
  eventId: string;
  status: EventStatus;
  registration: RegistrationState;
  initial: WizardInitial;
  initialStep: Step;
}) {
  const router = useRouter();
  const locked = status !== "draft";
  const [step, setStep] = useState<Step>(initialStep);
  const [info, setInfo] = useState(initial.info);
  const [categories, setCategories] = useState(initial.categories);
  const [rules, setRules] = useState(initial.rules);
  const [rulesVersion, setRulesVersion] = useState(initial.rulesVersion);
  const [previewOpen, setPreviewOpen] = useState(false);

  const infoSave = useAutosave({
    value: info,
    validate: validator(infoSchema),
    save: (value) => saveInfo(eventId, value),
    onSaved: (data, sent) =>
      setInfo((current) => ({ ...current, sessions: attachIds(current.sessions, sent.sessions, data.sessions) })),
  });
  const categoriesSave = useAutosave({
    value: categories,
    validate: validator(categoriesSchema),
    save: (value) => saveCategories(eventId, value),
    onSaved: (data, sent) =>
      setCategories((current) => ({
        ...current,
        categories: attachIds(current.categories, sent.categories, data.categories),
      })),
  });
  const rulesSave = useAutosave({
    value: rules,
    validate: validator(rulesSchema),
    save: (value) => saveRules(eventId, value),
    onSaved: (data) => setRulesVersion(data.version),
  });

  const state = overall([infoSave.state, categoriesSave.state, rulesSave.state]);
  const failure = infoSave.failure ?? categoriesSave.failure ?? rulesSave.failure;
  const dirty = infoSave.dirty || categoriesSave.dirty || rulesSave.dirty;

  // Leaving the page with unsaved changes asks for confirmation (the browser shows its own text).
  useEffect(() => {
    if (!dirty && state !== "invalid") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, state]);

  const goTo = (next: Step) => {
    setStep(next);
    window.history.replaceState(null, "", `?etape=${next}`);
    window.scrollTo({ top: 0 });
  };

  /** Saves every section now. False when something is refused (the indicator says what to fix). */
  async function flushAll(): Promise<boolean> {
    const results = await Promise.all([infoSave.flush(), categoriesSave.flush(), rulesSave.flush()]);
    return results.every(Boolean);
  }

  async function next() {
    if (!(await flushAll())) {
      // Brings the first field to fix into view (the save indicator above says why nothing moved on).
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (step === 3) router.push(`/staff/evenements/${eventId}`);
    else goTo((step + 1) as Step);
  }

  const model = useMemo(
    () => previewFromValues(info, categories, rules, { status, registration }),
    [info, categories, rules, status, registration],
  );

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-(--space-stack) @[52rem]:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <nav aria-label={t.stepLabel(step, 3)} className="flex flex-col gap-2">
            <ol className="grid grid-cols-3 gap-2">
              {t.steps.map((label, index) => {
                const number = (index + 1) as Step;
                const current = number === step;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => goTo(number)}
                      aria-current={current ? "step" : undefined}
                      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-field border-2 px-2 text-sm sm:justify-start sm:px-3 ${
                        current ? "border-ink bg-ink font-bold text-paper" : "border-line bg-surface"
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          current ? "bg-coral text-night" : "bg-paper text-night"
                        }`}
                      >
                        {number}
                      </span>
                      <span className="sr-only text-left leading-tight sm:not-sr-only">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p aria-hidden className="text-sm sm:hidden">
              <span className="text-muted">{t.stepLabel(step, 3)} : </span>
              <span className="font-bold">{t.steps[step - 1]}</span>
            </p>
          </nav>

          {locked && (
            <p role="note" className="rounded-field bg-warning-bg px-4 py-3 text-sm font-medium text-warning">
              {t.lockedNotice}
            </p>
          )}

          <div className="rounded-card border border-line bg-surface p-4 shadow-soft-sm md:p-6 [&_section]:border-t [&_section]:border-line [&_section]:pt-8 [&_section:first-child]:border-t-0 [&_section:first-child]:pt-0">
            {step === 1 && <StepInfo values={info} onChange={setInfo} errors={infoSave.errors} locked={locked} />}
            {step === 2 && (
              <StepCategories
                values={categories}
                onChange={setCategories}
                errors={categoriesSave.errors}
                locked={locked}
              />
            )}
            {step === 3 && (
              <StepDocuments
                categories={categories}
                rules={rules}
                onCategories={setCategories}
                onRules={setRules}
                errors={{ categories: categoriesSave.errors, rules: rulesSave.errors }}
                rulesVersion={rulesVersion}
              />
            )}
          </div>

          <div
            data-allow-overflow
            className="sticky bottom-2 z-10 flex flex-col gap-3 rounded-[1.5rem] border border-line bg-surface/95 px-4 py-3 shadow-soft backdrop-blur sm:bottom-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:rounded-[2rem] sm:px-5"
          >
            <SaveIndicator state={state} failure={failure} />
            <div className="flex gap-3">
              {step > 1 && (
                <Button
                  variant="secondary"
                  aria-label={t.previous}
                  className="w-12 shrink-0 px-0! sm:w-auto sm:px-6!"
                  onClick={() => goTo((step - 1) as Step)}
                >
                  <ArrowLeft aria-hidden className="size-5" />
                  <span className="hidden sm:inline">{t.previous}</span>
                </Button>
              )}
              <Button onClick={() => void next()} loading={state === "saving"} className="grow sm:grow-0">
                {step === 3 ? t.finish : t.next}
              </Button>
            </div>
          </div>
        </div>

        <aside aria-label={t.preview} className="min-w-0 @[52rem]:sticky @[52rem]:top-4 @[52rem]:self-start">
          <div className="@[52rem]:hidden">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPreviewOpen((open) => !open)}
              aria-expanded={previewOpen}
            >
              {previewOpen ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
              {previewOpen ? t.previewHide : t.previewToggle}
            </Button>
            {previewOpen && (
              <div className="mt-3">
                <EventPreview model={model} idPrefix="preview-mobile" />
              </div>
            )}
          </div>
          <div className="hidden @[52rem]:block">
            <p className="h-sub mb-2 text-base">{t.preview}</p>
            <EventPreview model={model} idPrefix="preview-desktop" />
          </div>
        </aside>
      </div>
    </div>
  );
}
