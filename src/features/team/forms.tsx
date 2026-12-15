"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_orgTeam } from "@/messages/sections/orgTeam";

const t = sec_orgTeam;
type TeamRole = "event_manager" | "finance" | "document_verifier" | "communication";
const roleOptions = (["finance", "document_verifier", "communication", "event_manager"] as const).map((r) => ({
  value: r,
  label: t.roleLabels[r],
}));

type Answer = { ok: true; created?: boolean; temporaryPassword?: string };

function useCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function call(body: unknown, success: string): Promise<Answer | null> {
    setBusy(true);
    const answer = await apiPost<Answer>("/api/equipe/membres", body);
    setBusy(false);
    setMessage(answer.ok ? { ok: true, text: success } : { ok: false, text: answer.error.message || t.errors.generic });
    if (answer.ok) router.refresh();
    return answer.ok ? answer.data : null;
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

export function MemberRowActions({
  memberId,
  role,
  editable,
}: {
  memberId: string;
  role: TeamRole;
  editable: boolean;
}) {
  const { busy, message, call } = useCall();
  const [next, setNext] = useState<TeamRole>(role);
  if (!editable) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <FormField label={t.change}>
          {(f) => (
            <NativeSelect
              {...f}
              value={next}
              onChange={(e) => setNext(e.target.value as TeamRole)}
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
          {t.remove}
        </Button>
      </div>
      <Message message={message} />
    </div>
  );
}

/** The provisional password is shown once, in this window, and never kept by the page after it is closed. */
function PasswordNotice({ password, onClose }: { password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      role="alertdialog"
      aria-labelledby="team-pw-title"
      className="border-line-strong flex flex-col gap-3 rounded-field border p-4"
    >
      <h3 id="team-pw-title" className="h-sub">
        {t.add.passwordTitle}
      </h3>
      <p>{t.add.passwordLead}</p>
      <p className="font-mono text-2xl font-bold tracking-wider break-all select-all">{password}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(password).then(() => setCopied(true));
          }}
        >
          {copied ? t.add.copied : t.add.copy}
        </Button>
        <Button onClick={onClose}>{t.add.close}</Button>
      </div>
    </div>
  );
}

export function AddMemberForm({ organizationId }: { organizationId: string }) {
  const { busy, message, call } = useCall();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<TeamRole>("finance");
  const [password, setPassword] = useState<string | null>(null);
  if (password) return <PasswordNotice password={password} onClose={() => setPassword(null)} />;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void call(
          {
            action: "add",
            organizationId,
            email,
            firstName: firstName || undefined,
            lastName: lastName || undefined,
            role,
          },
          t.add.done,
        ).then((answer) => {
          if (!answer) return;
          setEmail("");
          setFirstName("");
          setLastName("");
          if (answer.temporaryPassword) setPassword(answer.temporaryPassword);
        });
      }}
    >
      <FormField label={t.add.email}>
        {(f) => (
          <Input
            {...f}
            type="email"
            autoComplete="off"
            value={email}
            maxLength={254}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
      </FormField>
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        <FormField label={t.add.firstName}>
          {(f) => <Input {...f} value={firstName} maxLength={60} onChange={(e) => setFirstName(e.target.value)} />}
        </FormField>
        <FormField label={t.add.lastName}>
          {(f) => <Input {...f} value={lastName} maxLength={60} onChange={(e) => setLastName(e.target.value)} />}
        </FormField>
      </div>
      <FormField label={t.add.role} hint={t.roleHelp[role]}>
        {(f) => (
          <NativeSelect
            {...f}
            value={role}
            onChange={(e) => setRole(e.target.value as TeamRole)}
            options={roleOptions}
          />
        )}
      </FormField>
      <div>
        <Button type="submit" loading={busy} disabled={!email.includes("@")}>
          {t.add.action}
        </Button>
      </div>
      <Message message={message} />
    </form>
  );
}
