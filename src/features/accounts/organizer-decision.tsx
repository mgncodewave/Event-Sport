"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_staff } from "@/messages/sections/staff";
import { sec_errors } from "@/messages/sections/errors";

const messages = { staff: sec_staff, errors: sec_errors } as const;

const t = messages.staff.applications;
type Refusal = keyof typeof t.refusals;

/** E3: accept, or refuse with a reason sent to the applicant. */
export function OrganizerDecision({ id }: { id: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    const result = await apiPost("/api/administration/organisateurs", { id, approve, note: note || undefined });
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: approve ? t.done.approved : t.done.rejected });
      return router.refresh();
    }
    const code = !result.offline ? result.error.fields?.code : undefined;
    setMessage({
      ok: false,
      text: code && code in t.refusals ? t.refusals[code as Refusal] : messages.errors.ERREUR_INTERNE,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <FormField label={t.note}>
        {(f) => <Input {...f} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button loading={busy} onClick={() => void decide(true)}>
          {t.approve}
        </Button>
        <Button variant="secondary" loading={busy} onClick={() => void decide(false)}>
          {t.reject}
        </Button>
      </div>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-green-ink" : "font-medium text-danger"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
