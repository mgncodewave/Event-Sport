"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertCircle, Baby, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatFcfa } from "@/lib/money";
import { sec_registration } from "@/messages/sections/registration";
import { startRegistration, type StartState } from "./actions";
import { isEditable } from "./status";
import type { StartOption } from "./types";

const messages = { registration: sec_registration } as const;

const t = messages.registration.start;
const initial: StartState = { status: "idle" };

const choiceOf = (participantId: string, categoryId: string) => `${participantId}|${categoryId}`;
const isSelectable = (c: StartOption["categories"][number]) => c.isOpen && c.remaining > 0;

/**
 * S06 step 1: who takes part, in which category. One radio group for the whole screen (a person and a category are
 * chosen together), plain HTML so that it works before any script has loaded. The categories shown, their price
 * and their seats left come from the database; the form only sends identifiers. A file that holds nothing yet
 * (draft or expired) stays here: its category is marked and preselected, and picking another one moves the file,
 * so a full category is never a dead end. A file that holds a seat or is paid can only be opened.
 */
export function StartForm({ eventId, options }: { eventId: string; options: StartOption[] }) {
  const [state, action, pending] = useActionState(startRegistration, initial);
  // The first file already started whose category can still be taken is preselected: "Continuer" resumes it.
  const [choice, setChoice] = useState(() => {
    for (const option of options) {
      const current = option.existing && isEditable(option.existing.status) ? option.existing.categoryId : null;
      if (current && option.categories.some((c) => c.id === current && isSelectable(c))) {
        return choiceOf(option.participantId, current);
      }
    }
    return "";
  });
  // Someone whose started file has no open category left sees a link to the file instead of an empty choice.
  const resumeOnly = (option: StartOption) =>
    Boolean(option.existing) &&
    (!isEditable(option.existing!.status) || !option.categories.some((c) => isSelectable(c)));
  const selectable = options.some((o) => !resumeOnly(o) && o.categories.some((c) => isSelectable(c)));

  return (
    <form action={action} className="flex flex-col gap-(--space-stack)">
      <input type="hidden" name="eventId" value={eventId} />
      {options.map((option) => (
        <fieldset key={option.participantId} className="min-w-0">
          <legend className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-bold">
            {option.isMinor ? (
              <Baby aria-hidden className="size-5 text-forest" />
            ) : (
              <UserRound aria-hidden className="size-5 text-forest" />
            )}
            <span>
              {option.firstName} {option.lastName}
            </span>
            <span className="text-sm font-medium text-muted">
              {option.isSelf ? t.self : t.child}
              {option.age !== null && ` · ${t.age(option.age)}`}
            </span>
          </legend>

          {resumeOnly(option) ? (
            <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex flex-col gap-1">
                <span className="font-medium">{t.alreadyHere}</span>
                <StatusBadge status={option.existing!.status} className="self-start" />
              </span>
              <Button asChild variant="secondary" size="sm">
                <Link href={`/inscriptions/${option.existing!.id}`}>
                  {isEditable(option.existing!.status) ? t.resume : t.view}
                </Link>
              </Button>
            </Card>
          ) : option.categories.length === 0 ? (
            <p className="rounded-field border border-dashed border-line bg-white/70 px-4 py-3 text-muted">
              {t.noCategory}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {option.existing && <p className="text-sm text-muted">{t.changeHint}</p>}
              {option.categories.map((category) => {
                const open = category.isOpen;
                const full = category.remaining <= 0;
                const blocked = !open || full;
                const value = choiceOf(option.participantId, category.id);
                const current = option.existing?.categoryId === category.id;
                return (
                  <label
                    key={category.id}
                    className="flex min-h-14 cursor-pointer items-center gap-3 rounded-field border border-line bg-surface px-4 py-3 has-checked:border-forest has-checked:bg-forest-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest has-disabled:cursor-not-allowed has-disabled:bg-paper has-disabled:text-muted"
                  >
                    <input
                      type="radio"
                      name="choice"
                      value={value}
                      checked={choice === value}
                      onChange={() => setChoice(value)}
                      disabled={blocked}
                      required
                      className="size-6 shrink-0 accent-forest"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium break-words">{category.label}</span>
                      <span className="text-sm text-muted">
                        {category.priceFcfa === 0 ? t.free : formatFcfa(category.priceFcfa)}
                        {!blocked && ` · ${t.seatsLeft(category.remaining)}`}
                        {current && ` · ${t.current}`}
                      </span>
                    </span>
                    {blocked && (
                      <span className="shrink-0 rounded-full bg-neutral-bg px-2.5 py-0.5 text-sm font-bold text-ink">
                        {!open ? t.closed : t.full}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>
      ))}

      {state.status === "error" && state.message && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0" />
          {state.message}
        </p>
      )}

      {selectable && (
        <Button type="submit" block loading={pending} className="sm:w-auto sm:self-start">
          {t.submit}
        </Button>
      )}
    </form>
  );
}
