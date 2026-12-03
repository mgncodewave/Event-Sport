import { connection } from "next/server";
import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { paymentDeps } from "@/server/payments/context";
import { checkPaymentNow } from "@/server/payments/flows";

const handler = route({ name: "payments_check_now" }, async ({ request }) => {
  await connection();
  const id = new URL(request.url).pathname.split("/").at(-2) ?? "";
  if (!z.uuid().safeParse(id).success) throw new AppError("INTROUVABLE");
  const context = await requireUser();
  return checkPaymentNow(paymentDeps(context), id);
});

/** "Check now" on the waiting screen: the server asks the aggregator, never the browser; one question per 30 seconds. */
export const POST = (request: Request) => handler(request);
