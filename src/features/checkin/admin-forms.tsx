"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_checkinAdmin } from "@/messages/sections/checkinAdmin";

const messages = { checkinAdmin: sec_checkinAdmin } as const;

const t = messages.checkinAdmin;

function useCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function call(path: string, body: unknown, success: string) {
    setBusy(true);
    const answer = await apiPost(path, body);
    setBusy(false);
    setMessage(answer.ok ? { ok: true, text: success } : { ok: false, text: answer.error.message || t.errors.generic });
    if (answer.ok) router.refresh();
    return answer.ok;
  }
  return { busy, message, call };
}

function Message({ message }: { message: { ok: boolean; text: string } | null }) {
  if (!message) return null;
  return (
    <p
      role={message.ok ? "status" : "alert"}
      className={message.ok ? "font-medium text-green-ink" : "font-medium text-danger"}
    >
      {message.text}
    </p>
  );
}

export function RevokeDeviceButton({ deviceId, label }: { deviceId: string; label: string }) {
  const { busy, message, call } = useCall();
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        size="sm"
        aria-label={t.devices.revokeFor(label)}
        loading={busy}
        onClick={() => void call(`/api/checkin/appareils/${deviceId}/revoquer`, {}, t.devices.revokeDone)}
      >
        {t.devices.revoke}
      </Button>
      <Message message={message} />
    </div>
  );
}

export function ResolveIncidentForm({ incidentId }: { incidentId: string }) {
  const { busy, message, call } = useCall();
  const [text, setText] = useState("");
  return (
    <form
      className="flex flex-col gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void call(`/api/checkin/incidents/${incidentId}/resoudre`, { resolution: text }, t.incidents.resolved);
      }}
    >
      <FormField label={t.incidents.resolutionLabel} required>
        {(p) => <Input {...p} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />}
      </FormField>
      <Button type="submit" variant="secondary" size="sm" loading={busy} disabled={text.trim().length < 3}>
        {t.incidents.resolve}
      </Button>
      <Message message={message} />
    </form>
  );
}

export function SupervisorPinForm({ eventId }: { eventId: string }) {
  const { busy, message, call } = useCall();
  const [pin, setPin] = useState("");
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        if (await call("/api/checkin/superviseur", { eventId, pin }, t.supervisor.done)) setPin("");
      }}
    >
      <FormField label={t.supervisor.pin} required>
        {(p) => (
          <Input
            {...p}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            name="supervisor-pin"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
          />
        )}
      </FormField>
      <Button type="submit" loading={busy} disabled={pin.length < 4}>
        {t.supervisor.submit}
      </Button>
      <Message message={message} />
    </form>
  );
}

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="print:hidden">
      {t.sheet.print}
    </Button>
  );
}
