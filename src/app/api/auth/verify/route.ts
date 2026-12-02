import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { parseGabonNational } from "@/lib/phone";
import { verifyLoginCode } from "@/server/auth/otp";
import { otpDeps } from "@/server/auth/otp-deps";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const body = z.object({ phone: z.string().max(32), code: z.string().max(12) });

/** S04 step 2: check the code and open the session (cookies set by the Supabase server client). */
export const POST = route({ name: "auth.verify", body }, async ({ body }) => {
  const phone = parseGabonNational(body.phone);
  if (!phone) throw new AppError("VALIDATION", { fields: { phone: "format" } });
  await verifyLoginCode(await otpDeps(), { phone, code: body.code.replace(/\s/g, "") });

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("first_name, birth_date").maybeSingle();
  const complete = Boolean(data?.first_name && data.birth_date);
  return { next: complete ? "/profil" : "/profil?etape=identite" };
});
