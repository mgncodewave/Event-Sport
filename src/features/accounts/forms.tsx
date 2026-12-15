"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_accountsAdmin } from "@/messages/sections/accountsAdmin";

const messages = { accountsAdmin: sec_accountsAdmin } as const;

const t = messages.accountsAdmin;
type StaffRole = "event_manager" | "finance" | "document_verifier" | "communication" | "platform_admin";
const roleOptions = (["event_manager", "finance", "document_verifier", "communication", "platform_admin"] as const).map(
  (r) => ({ value: r, label: t.roleLabels[r] }),
);

function useCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function call(body: unknown, success: string) {
    setBusy(true);
    const answer = await apiPost("/api/administration/comptes", body);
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

export function RoleRowActions({ memberId, role, editable }: { memberId: string; role: StaffRole; editable: boolean }) {
  const { busy, message, call } = useCall();
  const [next, setNext] = useState<StaffRole>(role);
  if (!editable) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <FormField label={t.change}>
          {(f) => (
            <NativeSelect
              {...f}
              value={next}
              onChange={(e) => setNext(e.target.value as StaffRole)}
              options={roleOptions}
            />
          )}
        </FormField>
        <Button
          variant="secondary"
          loading={busy}
          disabled={next === role}
          onClick={() => void call({ action: "change_role", memberId, role: next }, t.done.change_role)}
        >
          {t.apply}
        </Button>
        <Button
          variant="secondary"
          loading={busy}
          onClick={() => void call({ action: "revoke", memberId }, t.done.revoke)}
        >
          {t.revoke}
        </Button>
      </div>
      <Message message={message} />
    </div>
  );
}

export function SuspendControl({ profileId, suspended }: { profileId: string; suspended: boolean }) {
  const { busy, message, call } = useCall();
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-col gap-2">
      {suspended ? (
        <Button
          variant="secondary"
          loading={busy}
          onClick={() => void call({ action: "reinstate", profileId }, t.done.reinstate)}
        >
          {t.reinstate}
        </Button>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <FormField label={t.reason}>
            {(f) => <Input {...f} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}
          </FormField>
          <Button
            variant="secondary"
            loading={busy}
            disabled={reason.trim().length < 3}
            onClick={() => void call({ action: "suspend", profileId, reason }, t.done.suspend)}
          >
            {t.suspend}
          </Button>
        </div>
      )}
      <Message message={message} />
    </div>
  );
}

export function GrantForm({ organizations }: { organizations: { id: string; name: string }[] }) {
  const { busy, message, call } = useCall();
  const [identifier, setIdentifier] = useState("");
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [role, setRole] = useState<StaffRole>("event_manager");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void call({ action: "grant", identifier, organizationId, role }, t.grant.done).then(
          (ok) => ok && setIdentifier(""),
        );
      }}
    >
      <FormField label={t.grant.identifier}>
        {(f) => <Input {...f} value={identifier} maxLength={120} onChange={(e) => setIdentifier(e.target.value)} />}
      </FormField>
      <FormField label={t.grant.organization}>
        {(f) => (
          <NativeSelect
            {...f}
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            options={organizations.map((o) => ({ value: o.id, label: o.name }))}
          />
        )}
      </FormField>
      <FormField label={t.grant.role}>
        {(f) => (
          <NativeSelect
            {...f}
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            options={roleOptions}
          />
        )}
      </FormField>
      <div>
        <Button type="submit" loading={busy} disabled={identifier.trim().length < 5 || !organizationId}>
          {t.grant.action}
        </Button>
      </div>
      <Message message={message} />
    </form>
  );
}
