import { z } from "zod";
import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { requirePhoneLogin } from "@/server/auth/phone-login";
import { confirmOldPhone } from "@/server/auth/phone-change";

const body = z.object({ code: z.string().max(12) });

export const POST = route({ name: "account.phone.confirm_old", body }, async ({ body }) => {
  requirePhoneLogin(); // changing the number sends SMS codes: off on the hosted platform (D-112)
  const { userId } = await requireUser();
  await confirmOldPhone(userId, body.code.replace(/\s/g, ""));
  return { sent: true };
});
