"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isCalendarDate } from "@/lib/dates";
import { parseGabonNational } from "@/lib/phone";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { log } from "@/lib/log";
import { sec_profile } from "@/messages/sections/profile";
import { sec_form } from "@/messages/sections/form";
import { sec_auth } from "@/messages/sections/auth";
import { sec_errors } from "@/messages/sections/errors";

const messages = { profile: sec_profile, form: sec_form, auth: sec_auth, errors: sec_errors } as const;

export interface FormState {
  status: "idle" | "success" | "error";
  message?: string;
  fields?: Record<string, string>;
}

const t = messages.profile;

/** A session that expired while the page stayed open goes back to sign-in, instead of crashing the profile page. */
async function userOrSignIn() {
  try {
    return await requireUser();
  } catch (error) {
    if (error instanceof AppError) redirect("/connexion?raison=session&suite=/profil");
    throw error;
  }
}
const name = z.string().trim().min(1, messages.form.required).max(80);
const date = z.string().refine(isCalendarDate, "Date invalide");
const optionalPhone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    const parsed = parseGabonNational(v);
    if (!parsed) ctx.addIssue({ code: "custom", message: messages.auth.phoneInvalid });
    return parsed;
  });

const profileSchema = z.object({
  first_name: name,
  last_name: name,
  birth_date: date.optional(),
  sex: z.enum(["female", "male"], { message: messages.form.required }),
  city: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null),
  emergency_contact_name: z
    .string()
    .trim()
    .max(120)
    .transform((v) => v || null),
  emergency_contact_phone: optionalPhone,
});

function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0])] ??= issue.message;
  return fields;
}

const entries = (formData: FormData) =>
  Object.fromEntries(Array.from(formData.entries()).filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** S05 "Mes informations". The birth date can be set once; afterwards only the organisation corrects it. */
export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await userOrSignIn();
  const parsed = profileSchema.safeParse(entries(formData));
  if (!parsed.success)
    return { status: "error", message: messages.errors.VALIDATION, fields: fieldErrors(parsed.error) };

  const { data: current } = await supabase.from("profiles").select("birth_date").eq("id", userId).single();
  const { birth_date, ...rest } = parsed.data;
  const newBirthDate = current?.birth_date ? null : (birth_date ?? null);
  const update = newBirthDate ? { ...rest, birth_date: newBirthDate } : rest;

  const { error } = await supabase.from("profiles").update(update).eq("id", userId);
  if (error) {
    if (error.message.includes("minor_cannot_hold_account")) {
      return { status: "error", message: t.minorAccount, fields: { birth_date: t.minorAccount } };
    }
    log.error("profile_update_failed", { code: error.code });
    return { status: "error", message: messages.errors.ERREUR_INTERNE };
  }
  // Keep the "self" participant in sync once the profile is complete.
  if (newBirthDate ?? current?.birth_date) await supabase.rpc("ensure_self_participant");
  revalidatePath("/profil");
  return { status: "success", message: t.saved };
}

const childSchema = z.object({
  first_name: name,
  last_name: name,
  birth_date: date,
  sex: z.enum(["female", "male"], { message: messages.form.required }),
  relationship: z.enum(["mother", "father", "legal_guardian", "other"], { message: messages.form.required }),
  consent: z.literal("on", { message: t.consentRequired }),
  city: z.string().trim().max(80).optional(),
});

/** S05 "Ajouter un enfant" (M01-04). The link is created "pending verification" (doc 09 §6.4). */
export async function addChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await userOrSignIn();
  const parsed = childSchema.safeParse(entries(formData));
  if (!parsed.success)
    return { status: "error", message: messages.errors.VALIDATION, fields: fieldErrors(parsed.error) };
  const c = parsed.data;
  const { error } = await supabase.rpc("add_child", {
    p_first_name: c.first_name,
    p_last_name: c.last_name,
    p_birth_date: c.birth_date,
    p_sex: c.sex,
    p_relationship: c.relationship,
    p_consent: true,
    p_city: c.city || undefined,
  });
  if (error) {
    if (error.message.includes("child_not_minor")) return { status: "error", fields: { birth_date: t.childNotMinor } };
    if (error.message.includes("profile_incomplete")) return { status: "error", message: t.profileIncomplete };
    log.error("add_child_failed", { code: error.code });
    return { status: "error", message: messages.errors.ERREUR_INTERNE };
  }
  revalidatePath("/profil");
  return { status: "success", message: t.childAdded };
}
