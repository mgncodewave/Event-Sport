import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { isE164 } from "@/lib/phone";
import { requireUser } from "@/server/auth/guards";
import { requirePhoneLogin } from "@/server/auth/phone-login";
import { confirmNewPhone } from "@/server/auth/phone-change";

const body = z.object({ code: z.string().max(12) });

export const POST = route({ name: "account.phone.confirm_new", body }, async ({ body }) => {
  requirePhoneLogin(); // changing the number sends SMS codes: off on the hosted platform (D-112)
  const { supabase, userId } = await requireUser();
  const [{ data: profile }, { data: isStaff }] = await Promise.all([
    supabase.from("profiles").select("phone").eq("id", userId).single(),
    supabase.rpc("has_staff_grant"),
  ]);
  if (!profile?.phone || !isE164(profile.phone)) throw new AppError("CONFLIT");
  return confirmNewPhone(userId, profile.phone, Boolean(isStaff), body.code.replace(/\s/g, ""));
});
