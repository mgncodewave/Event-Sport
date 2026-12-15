"use client";

import { Ban, CalendarClock, Copy, Lock, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, Textarea } from "@/components/ui/form-field";
import { Dialog } from "@/components/ui/overlays";
import { sec_events } from "@/messages/sections/events";
import { cancelEvent, changeStatus, duplicateEvent, extendRegistration } from "./actions";
import type { EventStatus } from "./status";
import { TaskMessage } from "./task-message";
import { useTask } from "./use-task";

const messages = { events: sec_events } as const;

const t = messages.events.detail;

/** Phones: every action is a full-width button, so labels never wrap and the column stays aligned. */
const mobileFull = "w-full max-sm:px-3 max-sm:text-sm sm:w-auto";

interface Props {
  eventId: string;
  name: string;
  status: EventStatus;
  /** Checklist items still open (empty = ready to publish). */
  blockers: string[];
  canManage: boolean;
  canCreate: boolean;
}

function ExtendDialog({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);
  const task = useTask();
  const fields = task.result && !task.result.ok ? (task.result.fields ?? {}) : {};
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) task.reset();
      }}
      trigger={
        <Button variant="secondary" className={mobileFull}>
          <CalendarClock aria-hidden className="size-4" />
          {t.extendTitle}
        </Button>
      }
      title={t.extendTitle}
      description={t.extendLead}
    >
      <form
        method="POST"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          task.run(
            () =>
              extendRegistration(eventId, {
                until: String(data.get("until") ?? ""),
                reason: String(data.get("reason") ?? ""),
              }),
            () => setOpen(false),
          );
        }}
      >
        <FormField label={t.extendUntil} error={fields.until} required>
          {(p) => <Input {...p} name="until" type="datetime-local" />}
        </FormField>
        <FormField label={t.extendReason} hint={t.extendReasonHint} error={fields.reason} required>
          {(p) => <Textarea {...p} name="reason" rows={4} maxLength={500} />}
        </FormField>
        <TaskMessage result={task.result} />
        <Button type="submit" loading={task.pending}>
          {t.extendSubmit}
        </Button>
      </form>
    </Dialog>
  );
}

function CancelDialog({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);
  const task = useTask();
  const fields = task.result && !task.result.ok ? (task.result.fields ?? {}) : {};
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) task.reset();
      }}
      trigger={
        <Button variant="secondary" className={mobileFull}>
          <Ban aria-hidden className="size-4" />
          {t.cancelTitle}
        </Button>
      }
      title={t.cancelTitle}
      description={t.cancelLead}
    >
      <form
        method="POST"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
          task.run(
            () => cancelEvent(eventId, reason),
            () => setOpen(false),
          );
        }}
      >
        <FormField label={t.cancelReason} hint={t.extendReasonHint} error={fields.reason} required>
          {(p) => <Textarea {...p} name="reason" rows={4} maxLength={500} />}
        </FormField>
        <TaskMessage result={task.result} reauthNext={`/staff/evenements/${eventId}`} />
        <Button type="submit" variant="danger" loading={task.pending}>
          {t.cancelSubmit}
        </Button>
      </form>
    </Dialog>
  );
}

function DuplicateDialog({ eventId, name }: { eventId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const task = useTask<{ id: string }>();
  const fields = task.result && !task.result.ok ? (task.result.fields ?? {}) : {};
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) task.reset();
      }}
      trigger={
        <Button variant="secondary" className={mobileFull}>
          <Copy aria-hidden className="size-4" />
          {t.duplicateTitle}
        </Button>
      }
      title={t.duplicateTitle}
      description={t.duplicateLead}
    >
      <form
        method="POST"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("name") ?? "");
          task.run(
            () => duplicateEvent(eventId, value),
            (data) => task.router.push(`/staff/evenements/${data.id}/modifier`),
          );
        }}
      >
        <FormField label={t.duplicateName} error={fields.name} required>
          {(p) => <Input {...p} name="name" defaultValue={`${name} (copie)`} maxLength={120} />}
        </FormField>
        <TaskMessage result={task.result} />
        <Button type="submit" loading={task.pending}>
          {t.duplicateSubmit}
        </Button>
      </form>
    </Dialog>
  );
}

/** Life-cycle buttons of an event (publish, close, re-open, waiver, cancel, duplicate). */
export function EventActions({ eventId, name, status, blockers, canManage, canCreate }: Props) {
  const task = useTask();
  const ready = blockers.length === 0;
  // The message is fixed when the button is pressed: once the page refreshes, `status` has already changed
  // (a freshly published event would otherwise read "re-opened").
  const [outcome, setOutcome] = useState<{ to: "public" | "private" | "closed"; message: string } | null>(null);
  const last = outcome?.to ?? null;
  const go = (to: "public" | "private" | "closed") => {
    const message = to === "closed" ? t.closedOk : status === "draft" ? t.publishedOk : t.reopenedOk;
    setOutcome({ to, message });
    task.run(() => changeStatus(eventId, to));
  };

  return (
    <div className="flex flex-col gap-4">
      {canManage && status !== "cancelled" && (
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          {(status === "draft" || status === "closed") && (
            <>
              <Button
                onClick={() => go("public")}
                disabled={!ready}
                loading={task.pending && last === "public"}
                className={mobileFull}
              >
                <Send aria-hidden className="size-4" />
                {status === "draft" ? t.publish : t.reopen}
              </Button>
              <Button
                variant="secondary"
                className={mobileFull}
                onClick={() => go("private")}
                disabled={!ready}
                loading={task.pending && last === "private"}
              >
                <Lock aria-hidden className="size-4" />
                {status === "draft"
                  ? t.publishPrivate
                  : `${t.reopen} (${messages.events.status.private.toLowerCase()})`}
              </Button>
            </>
          )}
          {status === "private" && (
            <Button
              onClick={() => go("public")}
              disabled={!ready}
              loading={task.pending && last === "public"}
              className={mobileFull}
            >
              <Send aria-hidden className="size-4" />
              {t.publish}
            </Button>
          )}
          {(status === "public" || status === "private") && (
            <Button
              variant="secondary"
              className={mobileFull}
              onClick={() => go("closed")}
              loading={task.pending && last === "closed"}
            >
              {t.close}
            </Button>
          )}
          {(status === "public" || status === "private") && <ExtendDialog eventId={eventId} />}
          {status !== "draft" && <CancelDialog eventId={eventId} />}
        </div>
      )}
      {(status === "draft" || status === "closed") && canManage && !ready && (
        <p className="text-sm text-muted">{t.checklistBlocked}</p>
      )}
      {status === "draft" && canManage && ready && <p className="text-sm text-muted">{t.publishHint}</p>}
      <TaskMessage result={task.result} success={outcome?.message} reauthNext={`/staff/evenements/${eventId}`} />
      {canCreate && (
        <div>
          <DuplicateDialog eventId={eventId} name={name} />
        </div>
      )}
    </div>
  );
}
