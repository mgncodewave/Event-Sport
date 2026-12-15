"use client";

import { ArrowRight, Building2, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, PasswordInput } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { sec_staff } from "@/messages/sections/staff";
import { sec_errors } from "@/messages/sections/errors";

const messages = { staff: sec_staff, errors: sec_errors } as const;

const t = messages.staff.organizerSignup;
/** The address just typed, shown on the verification screen of this tab only (never in the URL). */
export const PENDING_EMAIL_KEY = "events-sporting-email-en-attente";

type Field = keyof typeof t.errors;

/** E3: request for an organizer space. Same answer whatever the address (anti-enumeration): on to the check screen. */
export function OrganizerSignup() {
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const body = {
      firstName: value("firstName"),
      lastName: value("lastName"),
      organizationName: value("organizationName"),
      email: value("email"),
      password: String(data.get("password") ?? ""),
    };
    const found: Partial<Record<Field, string>> = {};
    if (!body.firstName) found.firstName = t.errors.firstName;
    if (!body.lastName) found.lastName = t.errors.lastName;
    if (body.organizationName.length < 2 || body.organizationName.length > 120)
      found.organization = t.errors.organization;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) found.email = t.errors.email;
    if (body.password.length < 12) found.password = t.errors.password;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setPending(true);
    const result = await apiPost("/api/organisateurs/inscription", body);
    setPending(false);
    if (!result.ok) {
      return setErrors({
        generic:
          !result.offline && result.error.code === "TROP_DE_REQUETES"
            ? messages.errors.TROP_DE_REQUETES
            : t.errors.generic,
      });
    }
    try {
      sessionStorage.setItem(PENDING_EMAIL_KEY, body.email);
    } catch {
      // Storage blocked: the screen says "the address you typed".
    }
    router.push("/staff/connexion/verifier-email");
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label={t.firstName} error={errors.firstName} required>
          {(p) => <Input {...p} name="firstName" autoComplete="given-name" maxLength={60} />}
        </FormField>
        <FormField label={t.lastName} error={errors.lastName} required>
          {(p) => <Input {...p} name="lastName" autoComplete="family-name" maxLength={60} />}
        </FormField>
      </div>
      <FormField label={t.organization} error={errors.organization} required>
        {(p) => <Input {...p} name="organizationName" autoComplete="organization" maxLength={120} icon={Building2} />}
      </FormField>
      <FormField label={t.email} error={errors.email} required>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" maxLength={254} icon={Mail} />}
      </FormField>
      <FormField label={t.password} hint={t.passwordHint} error={errors.password} required>
        {(p) => <PasswordInput {...p} name="password" autoComplete="new-password" minLength={12} />}
      </FormField>
      {errors.generic && (
        <p role="alert" className="font-medium text-danger">
          {errors.generic}
        </p>
      )}
      <Button type="submit" block loading={pending}>
        {t.submit}
        <ArrowRight aria-hidden className="size-5" />
      </Button>
      <p className="text-sm">
        {t.already}{" "}
        <a href="/staff/connexion" className="font-semibold underline">
          {t.signIn}
        </a>
      </p>
    </form>
  );
}
