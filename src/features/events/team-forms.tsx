"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect } from "@/components/ui/form-field";
import { sec_events } from "@/messages/sections/events";
import { grantEventRole, revokeEventRole } from "./actions";
import { TaskMessage } from "./task-message";
import { useTask } from "./use-task";

const messages = { events: sec_events } as const;

const t = messages.events.team;
const roleOptions = (Object.keys(t.roles) as (keyof typeof t.roles)[]).map((value) => ({
  value,
  label: t.roles[value],
}));

/** Assigns a role limited to this event and a date. Critical: needs a recent authentication. */
export function GrantRoleForm({ eventId }: { eventId: string }) {
  const task = useTask();
  const [formKey, setFormKey] = useState(0);
  const fields = task.result && !task.result.ok ? (task.result.fields ?? {}) : {};
  return (
    <form
      method="POST"
      key={formKey}
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        task.run(
          () =>
            grantEventRole(eventId, {
              identifier: String(data.get("identifier") ?? ""),
              role: String(data.get("role") ?? ""),
              expires: String(data.get("expires") ?? ""),
            }),
          () => setFormKey((key) => key + 1),
        );
      }}
    >
      <FormField label={t.identifier} hint={t.identifierHint} error={fields.identifier} required>
        {(p) => <Input {...p} name="identifier" autoComplete="off" autoCapitalize="none" spellCheck={false} />}
      </FormField>
      <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
        <FormField label={t.role} error={fields.role} required>
          {(p) => <NativeSelect {...p} name="role" options={roleOptions} defaultValue="communication" />}
        </FormField>
        <FormField label={t.expires} hint={t.expiresHint} error={fields.expires} required>
          {(p) => <Input {...p} name="expires" type="datetime-local" />}
        </FormField>
      </div>
      <TaskMessage result={task.result} success={t.granted} reauthNext={`/staff/evenements/${eventId}/equipe`} />
      <Button type="submit" loading={task.pending} className="self-start">
        {t.submit}
      </Button>
    </form>
  );
}

export function RevokeButton({ eventId, memberId, label }: { eventId: string; memberId: string; label: string }) {
  const task = useTask();
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        size="sm"
        aria-label={label}
        loading={task.pending}
        onClick={() => task.run(() => revokeEventRole(eventId, memberId))}
      >
        {t.revoke}
      </Button>
      <TaskMessage result={task.result} reauthNext={`/staff/evenements/${eventId}/equipe`} />
    </div>
  );
}
