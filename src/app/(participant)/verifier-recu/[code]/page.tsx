import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { PageShell } from "@/components/app/page-shell";
import { Card } from "@/components/ui/layout";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { DatabaseRateLimiter, hashKey } from "@/lib/rate-limit";
import { serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Vérifier un reçu", robots: { index: false } };
export const instant = false;

/** Public check of a printed receipt: says whether it exists and its number, event, amount and date, nothing else. */
export default async function VerifyReceiptPage({ params }: PageProps<"/verifier-recu/[code]">) {
  await connection();
  const { code } = await params;
  const admin = createSupabaseAdminClient();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limit = await new DatabaseRateLimiter(admin).consume(
    { name: "receipt_verify", limit: 30, windowSeconds: 600 },
    await hashKey(ip, serverEnv().RATE_LIMIT_PEPPER),
  );
  let result: { receipt_number: number; event_name: string; amount_fcfa: number; issued_at: string } | null = null;
  if (limit.allowed && /^[0-9a-f]{12}$/i.test(code)) {
    const { data } = await admin.rpc("verify_receipt", { p_code: code });
    result = data?.[0] ?? null;
  }
  return (
    <PageShell title="Vérifier un reçu" width="narrow">
      <Card className="flex flex-col gap-2">
        {!limit.allowed ? (
          <p role="alert">Trop de vérifications. Réessaie dans quelques minutes.</p>
        ) : result ? (
          <>
            <h2 className="h-sub">Reçu authentique</h2>
            <p>
              Reçu n° {String(result.receipt_number).padStart(5, "0")} · {result.event_name}
            </p>
            <p>
              {formatFcfa(result.amount_fcfa)} · émis le {formatDayTime(new Date(result.issued_at))}
            </p>
          </>
        ) : (
          <>
            <h2 className="h-sub">Reçu introuvable</h2>
            <p>Ce code ne correspond à aucun reçu émis par Events Sporting. Contacte l&apos;organisateur.</p>
          </>
        )}
      </Card>
    </PageShell>
  );
}
