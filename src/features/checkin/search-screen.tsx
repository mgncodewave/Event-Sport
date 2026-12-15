"use client";

import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, Textarea } from "@/components/ui/form-field";
import { sec_door } from "@/messages/sections/door";
import { recordWaiver, type DoorSession } from "./door";
import { searchTickets } from "./search";
import type { ManifestTicket } from "./types";

const messages = { door: sec_door } as const;

const t = messages.door.search;

function WaiverForm({
  session,
  ticket,
  gate,
  online,
  onDone,
}: {
  session: DoorSession;
  ticket: ManifestTicket;
  gate: string;
  online: boolean;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4 rounded-2xl border-2 border-ink p-4"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const result = await recordWaiver(session, {
          ticketId: ticket.id,
          sessionId: ticket.session_id,
          gate,
          reason,
          supervisorPin: pin,
        });
        setBusy(false);
        if (result.ok) onDone();
        else setError(t.waiver.errors[result.why]);
      }}
    >
      <h3 className="h-sub">{t.waiver.title}</h3>
      <p>{t.waiver.lead}</p>
      {online && <p className="font-medium">{t.waiver.online}</p>}
      <FormField label={t.waiver.reason} hint={t.waiver.reasonHint} required>
        {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} />}
      </FormField>
      <FormField label={t.waiver.pin} error={error ?? undefined} required>
        {(p) => (
          <Input
            {...p}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            name="supervisor-pin"
          />
        )}
      </FormField>
      <Button type="submit" size="lg" block loading={busy}>
        {t.waiver.submit}
      </Button>
    </form>
  );
}

/** S22: search on the local list (name, phone tail, reference), then a clear file, and the waiver reserved to a supervisor. */
export function SearchScreen({
  session,
  gate,
  online,
  onChanged,
}: {
  session: DoorSession;
  gate: string;
  online: boolean;
  onChanged: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ManifestTicket | null>(null);
  const [done, setDone] = useState(false);
  const result = useMemo(() => searchTickets(session.manifest.tickets, query), [session.manifest.tickets, query]);
  const status = (ticket: ManifestTicket) => {
    const local = session.used.get(ticket.id);
    return ticket.status === "used" || local ? "used" : ticket.status;
  };

  if (picked) {
    const state = status(picked);
    return (
      <div className="flex flex-col gap-4">
        <Button
          variant="ghost"
          onClick={() => {
            setPicked(null);
            setDone(false);
          }}
          className="self-start"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t.back}
        </Button>
        <h2 className="h-sub">{picked.name}</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="font-medium">{messages.door.search.detailTitle}</dt>
          <dd>{picked.ref}</dd>
          <dt className="font-medium">Catégorie</dt>
          <dd>
            {picked.category}
            {picked.age !== null ? `, ${picked.age} ans` : ""}
          </dd>
          <dt className="font-medium">Téléphone</dt>
          <dd>{t.phone(picked.phone_last4)}</dd>
          <dt className="font-medium">État</dt>
          <dd>{t.statusLabels[state]}</dd>
        </dl>
        {done ? (
          <p role="status" className="rounded-2xl bg-green-bg p-4 font-semibold text-green-ink">
            {t.waiver.done}
          </p>
        ) : state === "used" ? null : (
          <WaiverForm
            session={session}
            ticket={picked}
            gate={gate}
            online={online}
            onDone={() => {
              setDone(true);
              onChanged();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FormField label={t.label} hint={t.hint}>
        {(p) => (
          <Input
            {...p}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            name="q"
          />
        )}
      </FormField>
      {query.trim().length >= 2 && result.rows.length === 0 && <p role="status">{t.empty}</p>}
      {result.total > result.rows.length && <p role="status">{t.tooMany(result.total)}</p>}
      <ul className="flex flex-col gap-2" aria-label={t.title}>
        {result.rows.map((ticket) => (
          <li key={ticket.id}>
            <button
              type="button"
              onClick={() => setPicked(ticket)}
              className="press flex min-h-16 w-full flex-col items-start rounded-2xl border-2 border-line bg-surface p-3 text-left hover:border-ink"
            >
              <span className="text-lg font-bold">{ticket.name}</span>
              <span className="text-sm text-muted">
                {ticket.category} · {ticket.ref} · {t.phone(ticket.phone_last4)} · {t.statusLabels[status(ticket)]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
