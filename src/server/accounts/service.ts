import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";
import { sec_accountsAdmin } from "@/messages/sections/accountsAdmin";
import type { AccountAction } from "./schemas";

const messages = { accountsAdmin: sec_accountsAdmin } as const;

type Supabase = SupabaseClient<Database>;
type PgError = { code?: string; message?: string };
const t = messages.accountsAdmin.errors;

/** Maps the database rules (raised by the functions, the only place they are enforced) to calm French answers. */
export function mapAccountError(error: PgError): AppError {
  const reason = error.message ?? "";
  if (reason.includes("cannot_change_self")) return new AppError("INTERDIT", { message: t.self });
  if (reason.includes("last_admin") || error.code === "P0001") return new AppError("CONFLIT", { message: t.lastAdmin });
  if (reason.includes("role_already_held")) return new AppError("CONFLIT", { message: t.alreadyHeld });
  if (reason.includes("grantee_unavailable")) return new AppError("VALIDATION", { message: t.unavailable });
  if (reason.includes("invalid_role")) return new AppError("VALIDATION", { message: t.invalidRole });
  if (reason.includes("reason")) return new AppError("VALIDATION", { message: t.reason });
  if (error.code === "P0002") return new AppError("INTROUVABLE");
  if (error.code === "42501") return new AppError("INTERDIT");
  if (error.code === "22023") return new AppError("VALIDATION");
  log.error("accounts_rpc_failed", { reason: error.code ?? "unknown" });
  return new AppError("ERREUR_INTERNE");
}

/** Runs one account action through the database functions with the caller's own session (aal2 is checked there). */
export async function runAccountAction(supabase: Supabase, input: AccountAction): Promise<void> {
  switch (input.action) {
    case "grant": {
      const { error } = await supabase.rpc("staff_account_grant", {
        p_identifier: input.identifier,
        p_organization_id: input.organizationId,
        p_role: input.role,
      });
      if (error) throw mapAccountError(error);
      return;
    }
    case "change_role": {
      const { error } = await supabase.rpc("staff_account_change_role", {
        p_member_id: input.memberId,
        p_role: input.role,
      });
      if (error) throw mapAccountError(error);
      return;
    }
    case "revoke": {
      const { error } = await supabase.rpc("staff_account_revoke", { p_member_id: input.memberId });
      if (error) throw mapAccountError(error);
      return;
    }
    case "suspend":
    case "reinstate": {
      const { error } = await supabase.rpc("staff_account_set_suspended", {
        p_profile_id: input.profileId,
        p_suspended: input.action === "suspend",
        p_reason: input.action === "suspend" ? input.reason : undefined,
      });
      if (error) throw mapAccountError(error);
      return;
    }
  }
}
