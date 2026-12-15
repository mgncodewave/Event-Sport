"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { sec_events } from "@/messages/sections/events";
import { createEvent, type CreateEventState } from "./actions";

const messages = { events: sec_events } as const;

const t = messages.events.create;
const idle: CreateEventState = { status: "idle" };

/** "Nouvel événement": name and sport open a draft, then the wizard takes over. */
export function CreateEventForm() {
  const [state, action, pending] = useActionState(createEvent, idle);
  const fields = state.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormField label={t.name} hint={t.nameHint} error={fields.name} required>
        {(p) => <Input {...p} name="name" autoComplete="off" maxLength={120} autoFocus />}
      </FormField>
      <FormField label={t.sport} hint={t.sportHint} error={fields.sport} required>
        {(p) => <Input {...p} name="sport" autoComplete="off" maxLength={60} />}
      </FormField>
      {state.message && (
        <p role="alert" className="font-medium text-danger">
          {state.message}
        </p>
      )}
      <Button type="submit" loading={pending}>
        {t.submit}
      </Button>
    </form>
  );
}
