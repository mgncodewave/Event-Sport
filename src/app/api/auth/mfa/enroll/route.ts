import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { qrCodeSource } from "@/lib/qr-source";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentUser, totpFactors } from "@/server/auth/mfa";

/** Starts TOTP enrolment. Only when no verified factor exists (otherwise recovery is the way). */
export const POST = route({ name: "auth.mfa.enroll" }, async () => {
  const supabase = await createSupabaseServerClient();
  await currentUser(supabase);
  const { verified, unverified } = await totpFactors(supabase);
  if (verified.length) throw new AppError("CONFLIT");
  for (const factor of unverified) await supabase.auth.mfa.unenroll({ factorId: factor.id });

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Events Sporting",
    friendlyName: `Events Sporting ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) throw new AppError("ERREUR_INTERNE", { cause: error });
  return {
    factorId: data.id,
    qrCode: qrCodeSource(data.totp.qr_code),
    secret: data.totp.secret,
  };
});
