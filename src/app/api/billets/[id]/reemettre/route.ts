import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { loadTicketById, reissueTicket } from "@/server/tickets/queries";

/** Reissue: a new ticket for the same file, the old one is voided at once (RG-11). Answers with the new ticket. */
export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "tickets_reissue" }, async () => {
    const { id } = await ctx.params;
    const context = await requireUser();
    const current = await loadTicketById(context.supabase, id);
    const outcome = await reissueTicket(context.supabase, current.registrationId);
    if (!outcome.ok) {
      if (outcome.code === "TROP_DE_DEMANDES") throw new AppError("TROP_DE_REQUETES");
      if (outcome.code === "DEJA_UTILISE") throw new AppError("CONFLIT");
      throw new AppError("INTROUVABLE");
    }
    return loadTicketById(context.supabase, outcome.ticketId);
  })(request);
}
