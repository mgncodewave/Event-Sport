import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { isE164, parseGabonNational } from "@/lib/phone";
import { requireUser } from "@/server/auth/guards";
import { requirePhoneLogin } from "@/server/auth/phone-login";
import { startPhoneChange } from "@/server/auth/phone-change";

const body = z.object({ phone: z.string().max(32) });

export const POST = route({ name: "account.phone.start", body }, async ({ body }) => {
  requirePhoneLogin(); // changing the number sends SMS codes: off on the hosted platform (D-112)
  const { supabase, userId } = await requireUser();
  const newPhone = parseGabonNational(body.phone);
  if (!newPhone) throw new AppError("VALIDATION", { fields: { phone: "format" } });
  const { data } = await supabase.from("profiles").select("phone").eq("id", userId).single();
  if (!data?.phone || !isE164(data.phone)) throw new AppError("CONFLIT");
  await startPhoneChange(userId, data.phone, newPhone);
  return { sent: true };
});
