import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { loadTicketById } from "@/server/tickets/queries";

/**
 * The ticket as the phone shows and keeps it (S09). The signed token comes back only while the ticket is active.
 * Row security decides who may read it: someone else's ticket is a plain 404, like an unknown one.
 */
export function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "tickets_get" }, async () => {
    const { id } = await ctx.params;
    const context = await requireUser();
    return loadTicketById(context.supabase, id);
  })(request);
}
