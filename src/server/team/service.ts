import "server-only";
import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { sec_orgTeam } from "@/messages/sections/orgTeam";
import type { TeamAction, TeamResult } from "./schemas";

type Supabase = SupabaseClient<Database>;
type PgError = { code?: string; message?: string };
const t = sec_orgTeam.errors;

/** Maps the database rules (raised by the functions, the only place they are enforced) to calm French answers. */
export function mapTeamError(error: PgError): AppError {
  const reason = error.message ?? "";
  if (reason.includes("cannot_change_self")) return new AppError("INTERDIT", { message: t.self });
  if (reason.includes("last_manager") || error.code === "P0001")
    return new AppError("CONFLIT", { message: t.lastManager });
  if (reason.includes("role_already_held")) return new AppError("CONFLIT", { message: t.alreadyHeld });
  if (reason.includes("grantee_unavailable")) return new AppError("VALIDATION", { message: t.unavailable });
  if (reason.includes("invalid_role")) return new AppError("VALIDATION", { message: t.invalidRole });
  if (error.code === "P0002") return new AppError("INTROUVABLE");
  if (error.code === "42501") return new AppError("INTERDIT");
  if (error.code === "22023") return new AppError("VALIDATION");
  log.error("team_rpc_failed", { reason: error.code ?? "unknown" });
  return new AppError("ERREUR_INTERNE");
}

// No look-alike characters (0/O, 1/l/I): the password is read out or typed by hand.
const ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 16 characters, about 93 bits: above the 12-character staff rule (doc 09). Never logged, shown once. */
export function temporaryPassword(): string {
  let out = "";
  for (let i = 0; i < 16; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

async function addMember(supabase: Supabase, input: Extract<TeamAction, { action: "add" }>): Promise<TeamResult> {
  const email = input.email.trim().toLowerCase();
  // The caller must manage this organization before any account is created (the database re-checks every step).
  const { error: scope } = await supabase.rpc("org_team_list", { p_organization_id: input.organizationId });
  if (scope) throw mapTeamError(scope);

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", escapeLike(email)).maybeSingle();

  let created: { id: string; password: string } | null = null;
  if (!existing) {
    const password = temporaryPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      // The address is confirmed by the person with a code at the first sign-in (E3), not by the manager.
      email_confirm: false,
      user_metadata: { signup_kind: "organizer", first_name: input.firstName, last_name: input.lastName },
    });
    if (error || !data.user) {
      log.error("team_account_create_failed", { reason: error?.code ?? "unknown" });
      throw new AppError("VALIDATION", { message: t.emailTaken });
    }
    created = { id: data.user.id, password };
    if (input.firstName || input.lastName) {
      await admin
        .from("profiles")
        .update({ first_name: input.firstName || null, last_name: input.lastName || null })
        .eq("id", data.user.id);
    }
  }

  const { error } = await supabase.rpc("org_team_grant", {
    p_organization_id: input.organizationId,
    p_identifier: email,
    p_role: input.role,
  });
  if (error) {
    // No orphan account when the role could not be given.
    if (created) await admin.auth.admin.deleteUser(created.id);
    throw mapTeamError(error);
  }
  return created ? { ok: true, created: true, temporaryPassword: created.password } : { ok: true, created: false };
}

/** Runs one team action with the caller's own session; the rules (organization, roles, last manager) live in the database. */
export async function runTeamAction(supabase: Supabase, input: TeamAction): Promise<TeamResult> {
  switch (input.action) {
    case "add":
      return addMember(supabase, input);
    case "change_role": {
      const { error } = await supabase.rpc("org_team_change_role", { p_member_id: input.memberId, p_role: input.role });
      if (error) throw mapTeamError(error);
      return { ok: true };
    }
    case "revoke": {
      const { error } = await supabase.rpc("org_team_revoke", { p_member_id: input.memberId });
      if (error) throw mapTeamError(error);
      return { ok: true };
    }
  }
}
