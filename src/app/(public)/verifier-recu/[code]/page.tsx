import type { Metadata } from "next";
import { headers } from "next/headers";
import { CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { PageShell } from "@/components/app/page-shell";
import { Card } from "@/components/ui/layout";
import { formatDayTime } from "@/lib/dates";
import { serverEnv } from "@/lib/env";
import { formatFcfa } from "@/lib/money";
import { DatabaseRateLimiter, hashKey } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.verifyReceipt;

export const metadata: Metadata = { title: t.title, robots: { index: false, follow: false } };
export const instant = false;

const CODE = /^[2-9A-HJKMNP-Z]{12}$/;

/**
 * Public check of a receipt (the QR code on the paper). Says valid or voided, the number, the amount and the event:
 * never a name, a phone or a reference. 30 checks per 10 minutes and per connection (the codes cannot be guessed:
 * 31^12 combinations, but a crawl is still refused).
 */
export default async function VerifyReceiptPage({ params }: PageProps<"/verifier-recu/[code]">) {
  const { code: raw } = await params;
  const code = raw.toUpperCase();
  const admin = createSupabaseAdminClient();
  const ip = clientIp(new Request("http://local", { headers: await headers() }));
  const decision = await new DatabaseRateLimiter(admin).consume(
    { name: "receipt_verify_ip_10m", limit: 30, windowSeconds: 600 },
    await hashKey(`receipt-verify:${ip}`, serverEnv().RATE_LIMIT_PEPPER),
  );

  let body: React.ReactNode;
  if (!decision.allowed) {
    body = <p role="alert">{t.limited}</p>;
  } else {
    const { data } = CODE.test(code) ? await admin.rpc("verify_receipt", { p_code: code }) : { data: null };
    const row = data?.[0];
    if (!row) {
      body = (
        <p role="status" className="flex items-center gap-2 text-lg font-bold">
          <HelpCircle aria-hidden className="size-6 shrink-0" />
          {t.unknown}
        </p>
      );
    } else {
      body = (
        <div className="flex flex-col gap-3">
          <p
            role="status"
            className={`flex items-center gap-2 text-lg font-bold ${row.valid ? "text-green-ink" : "text-danger"}`}
          >
            {row.valid ? (
              <CheckCircle2 aria-hidden className="size-6 shrink-0" />
            ) : (
              <XCircle aria-hidden className="size-6 shrink-0" />
            )}
            {row.valid ? t.valid : t.voided}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt className="text-muted">{t.number}</dt>
            <dd className="font-medium">{messages.payments.receipt.number(row.number)}</dd>
            <dt className="text-muted">{t.amount}</dt>
            <dd className="font-medium">{formatFcfa(row.amount_fcfa)}</dd>
            <dt className="text-muted">{t.event}</dt>
            <dd className="font-medium break-words">{row.event_name}</dd>
            <dt className="text-muted">{t.issued}</dt>
            <dd className="font-medium">{formatDayTime(new Date(row.issued_at))}</dd>
          </dl>
        </div>
      );
    }
  }

  return (
    <PageShell title={t.title} lead={t.lead} width="narrow" bell={false}>
      <Card>{body}</Card>
    </PageShell>
  );
}
