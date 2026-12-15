"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect, Textarea } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_risksAdmin } from "@/messages/sections/risksAdmin";

const messages = { risksAdmin: sec_risksAdmin } as const;

const t = messages.risksAdmin;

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

const ratings = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));
const statuses = (Object.keys(t.statuses) as (keyof typeof t.statuses)[]).map((k) => ({
  value: k,
  label: t.statuses[k],
}));

export function InstantiateRisksButton({ eventId }: { eventId: string }) {
  const { busy, message, call } = useCall();
  return (
    <div className="flex flex-col gap-2">
      <Button loading={busy} onClick={() => void call("/api/risques/instancier", { eventId }, t.start.done(58))}>
        {t.start.action}
      </Button>
      <Message message={message} />
    </div>
  );
}

export function RiskEditForm({
  riskId,
  probability,
  impact,
  status,
  note,
}: {
  riskId: string;
  probability: number;
  impact: number;
  status: keyof typeof t.statuses;
  note: string | null;
}) {
  const { busy, message, call } = useCall();
  const [p, setP] = useState(String(probability));
  const [i, setI] = useState(String(impact));
  const [s, setS] = useState<string>(status);
  const [n, setN] = useState(note ?? "");
  return (
    <form
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void call(
          `/api/risques/${riskId}`,
          { probability: Number(p), impact: Number(i), status: s, note: n },
          t.table.saved,
        );
      }}
    >
      <FormField label={t.table.probability}>
        {(f) => <NativeSelect {...f} value={p} onChange={(e) => setP(e.target.value)} options={ratings} />}
      </FormField>
      <FormField label={t.table.impact}>
        {(f) => <NativeSelect {...f} value={i} onChange={(e) => setI(e.target.value)} options={ratings} />}
      </FormField>
      <FormField label={t.table.status}>
        {(f) => <NativeSelect {...f} value={s} onChange={(e) => setS(e.target.value)} options={statuses} />}
      </FormField>
      <div className="sm:col-span-3">
        <FormField label={t.table.note}>
          {(f) => <Input {...f} value={n} onChange={(e) => setN(e.target.value)} maxLength={500} />}
        </FormField>
      </div>
      <div className="flex flex-col gap-2 sm:col-span-3">
        <Button type="submit" variant="secondary" size="sm" loading={busy} className="self-start">
          {t.table.save}
        </Button>
        <Message message={message} />
      </div>
    </form>
  );
}

export function IncidentForm({ eventId }: { eventId: string }) {
  const { busy, message, call } = useCall();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const severities = (Object.keys(t.incidents.severities) as (keyof typeof t.incidents.severities)[]).map((k) => ({
    value: k,
    label: t.incidents.severities[k],
  }));
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void call(
          "/api/incidents",
          { eventId, title, description: description || undefined, severity },
          t.incidents.form.done,
        ).then((ok) => {
          if (ok) {
            setTitle("");
            setDescription("");
          }
        });
      }}
    >
      <FormField label={t.incidents.form.titleLabel} required>
        {(f) => <Input {...f} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />}
      </FormField>
      <FormField label={t.incidents.form.descriptionLabel}>
        {(f) => (
          <Textarea
            {...f}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            rows={3}
          />
        )}
      </FormField>
      <FormField label={t.incidents.form.severityLabel}>
        {(f) => (
          <NativeSelect {...f} value={severity} onChange={(e) => setSeverity(e.target.value)} options={severities} />
        )}
      </FormField>
      <Button type="submit" loading={busy} disabled={title.trim().length < 3} className="self-start">
        {t.incidents.form.submit}
      </Button>
      <Message message={message} />
    </form>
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
        void call(`/api/incidents/${incidentId}/resoudre`, { resolution: text }, t.incidents.resolved);
      }}
    >
      <FormField label={t.incidents.resolutionLabel} required>
        {(f) => <Input {...f} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />}
      </FormField>
      <Button type="submit" variant="secondary" size="sm" loading={busy} disabled={text.trim().length < 3}>
        {t.incidents.resolve}
      </Button>
      <Message message={message} />
    </form>
  );
}
