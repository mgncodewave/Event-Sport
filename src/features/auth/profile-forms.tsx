"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, RadioGroup } from "@/components/ui/choice";
import { FormField, Input } from "@/components/ui/form-field";
import { purgeLocalTickets } from "@/features/tickets/store";
import { apiPost } from "@/lib/api/client";
import { sec_profile } from "@/messages/sections/profile";
import { sec_auth } from "@/messages/sections/auth";
import { addChild, updateProfile, type FormState } from "./profile-actions";

const messages = { profile: sec_profile, auth: sec_auth } as const;

const t = messages.profile;
const idle: FormState = { status: "idle" };

function Status({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={state.status === "error" ? "font-medium text-danger" : "font-medium text-green-ink"}
    >
      {state.message}
    </p>
  );
}

export interface ProfileValues {
  first_name: string | null;
  last_name: string | null;
  birth_date: string | null;
  sex: "female" | "male" | null;
  city: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
}

const sexOptions = [
  { value: "female", label: t.female },
  { value: "male", label: t.male },
];

/** S05 "Mes informations". */
export function ProfileForm({ values }: { values: ProfileValues }) {
  const [state, action, pending] = useActionState(updateProfile, idle);
  // "Profil enregistré." goes away as soon as the person edits again (real input only: the form reset after saving fires events too).
  const [seen, setSeen] = useState<FormState | null>(null);
  const f = state.fields ?? {};
  return (
    <form action={action} onChange={(e) => e.nativeEvent.isTrusted && setSeen(state)} className="flex flex-col gap-5" noValidate>
      <FormField label={t.firstName} hint={t.nameHint} error={f.first_name} required>
        {(p) => <Input {...p} name="first_name" autoComplete="given-name" defaultValue={values.first_name ?? ""} />}
      </FormField>
      <FormField label={t.lastName} error={f.last_name} required>
        {(p) => <Input {...p} name="last_name" autoComplete="family-name" defaultValue={values.last_name ?? ""} />}
      </FormField>
      <FormField
        label={t.birthDate}
        hint={values.birth_date ? t.birthDateLocked : undefined}
        error={f.birth_date}
        required
      >
        {(p) => (
          <Input
            {...p}
            name="birth_date"
            type="date"
            autoComplete="bday"
            defaultValue={values.birth_date ?? ""}
            readOnly={Boolean(values.birth_date)}
          />
        )}
      </FormField>
      <div>
        <RadioGroup
          name="sex"
          legend={`${t.sex} *`}
          options={sexOptions}
          defaultValue={values.sex ?? undefined}
          required
        />
        <p className="mt-1 text-sm text-muted">{t.sexHint}</p>
        {f.sex && (
          <p role="alert" className="mt-1 text-sm font-medium text-danger">
            {f.sex}
          </p>
        )}
      </div>
      <FormField label={t.city} error={f.city}>
        {(p) => <Input {...p} name="city" autoComplete="address-level2" defaultValue={values.city ?? ""} />}
      </FormField>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 font-bold">{t.emergency}</legend>
        <FormField label={t.emergencyName} error={f.emergency_contact_name}>
          {(p) => <Input {...p} name="emergency_contact_name" defaultValue={values.emergency_contact_name ?? ""} />}
        </FormField>
        <FormField
          label={t.emergencyPhone}
          hint={messages.auth.phoneHint.split(".")[0]}
          error={f.emergency_contact_phone}
        >
          {(p) => (
            <Input
              {...p}
              name="emergency_contact_phone"
              type="tel"
              inputMode="numeric"
              defaultValue={values.emergency_contact_phone?.replace(/^\+241/, "") ?? ""}
            />
          )}
        </FormField>
      </fieldset>
      {state.status === "success" && seen === state ? null : <Status state={state} />}
      <Button type="submit" loading={pending}>
        {t.save}
      </Button>
    </form>
  );
}

const relationshipOptions = Object.entries(t.relationships).map(([value, label]) => ({ value, label }));

/** S05 "Ajouter un enfant" (M01-04, RG-02). */
export function AddChildForm() {
  const [state, action, pending] = useActionState(addChild, idle);
  const f = state.fields ?? {};
  return (
    <form
      method="POST"
      action={action}
      className="flex flex-col gap-5"
      noValidate
      key={state.status === "success" ? state.message : "form"}
    >
      <FormField label={t.childFirstName} error={f.first_name} required>
        {(p) => <Input {...p} name="first_name" autoComplete="off" />}
      </FormField>
      <FormField label={t.childLastName} error={f.last_name} required>
        {(p) => <Input {...p} name="last_name" autoComplete="off" />}
      </FormField>
      <FormField label={t.childBirthDate} error={f.birth_date} required>
        {(p) => <Input {...p} name="birth_date" type="date" />}
      </FormField>
      <div>
        <RadioGroup name="sex" legend={`${t.sex} *`} options={sexOptions} required />
        {f.sex && (
          <p role="alert" className="mt-1 text-sm font-medium text-danger">
            {f.sex}
          </p>
        )}
      </div>
      <div>
        <RadioGroup name="relationship" legend={`${t.relationship} *`} options={relationshipOptions} required />
        {f.relationship && (
          <p role="alert" className="mt-1 text-sm font-medium text-danger">
            {f.relationship}
          </p>
        )}
      </div>
      <div>
        <Checkbox name="consent" label={t.consent} />
        {f.consent && (
          <p role="alert" className="mt-1 text-sm font-medium text-danger">
            {f.consent}
          </p>
        )}
      </div>
      <Status state={state} />
      <Button type="submit" variant="secondary" loading={pending}>
        {t.childSave}
      </Button>
    </form>
  );
}

/** Sign out this device or every device (M01-02, T04). */
export function SignOutButtons() {
  const [pending, setPending] = useState<"local" | "global" | null>(null);
  async function signOut(scope: "local" | "global") {
    setPending(scope);
    // The tickets kept on this phone go with the session (P08, T23).
    await purgeLocalTickets();
    await apiPost("/api/auth/signout", { scope });
    window.location.assign(scope === "global" ? "/connexion?raison=partout" : "/");
  }
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button variant="secondary" loading={pending === "local"} onClick={() => signOut("local")}>
        {messages.auth.signOut}
      </Button>
      <Button variant="ghost" loading={pending === "global"} onClick={() => signOut("global")}>
        {messages.auth.signOutEverywhere}
      </Button>
    </div>
  );
}
