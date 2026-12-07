import { connection } from "next/server";
import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { loadPaymentView } from "@/server/payments/queries";

const handler = route({ name: "payments_status" }, async ({ request }) => {
  await connection();
  const id = new URL(request.url).pathname.split("/").at(-1) ?? "";
  if (!z.uuid().safeParse(id).success) throw new AppError("INTROUVABLE");
  const context = await requireUser();
  const payment = await loadPaymentView(context.supabase, id);
  if (!payment) throw new AppError("INTROUVABLE"); // not found and not yours look the same
  return payment;
});

/** Status of one payment for the waiting screen (S08). What it says is the database's, read as the owner. */
export const GET = (request: Request) => handler(request);
