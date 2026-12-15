import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { qrMatrix, qrPath } from "@/features/tickets/qr";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.receipt;

/** Everything printed on a receipt: frozen at issue (snapshot), so a later rename changes nothing on paper. */
export interface ReceiptPrint {
  id: string;
  number: number;
  amountFcfa: number;
  issuedAt: string;
  verificationCode: string;
  verifyUrl: string;
  status: "issued" | "voided";
  voidedAt: string | null;
  voidReason: string | null;
  participant: string;
  event: string;
  organization: string | null;
  category: string | null;
  reference: string | null;
  mode: keyof typeof t.mode | null;
  operator: "airtel" | "moov" | null;
  mentions: string | null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Reads the snapshot column defensively: an old receipt (before E2) has the fields of its backfill only. */
export function receiptFromRow(
  row: {
    id: string;
    number: number;
    amount_fcfa: number;
    issued_at: string;
    verification_code: string;
    status: "issued" | "voided";
    voided_at: string | null;
    void_reason: string | null;
    snapshot: unknown;
  },
  verifyUrl: string,
): ReceiptPrint {
  const snap = (row.snapshot && typeof row.snapshot === "object" ? row.snapshot : {}) as Record<string, unknown>;
  const mode = str(snap.mode);
  const operator = str(snap.operator);
  return {
    id: row.id,
    number: row.number,
    amountFcfa: row.amount_fcfa,
    issuedAt: row.issued_at,
    verificationCode: row.verification_code,
    verifyUrl,
    status: row.status,
    voidedAt: row.voided_at,
    voidReason: row.void_reason,
    participant: str(snap.participant) ?? "",
    event: str(snap.event) ?? "",
    organization: str(snap.organization),
    category: str(snap.category),
    reference: str(snap.reference),
    mode: mode && mode in t.mode ? (mode as keyof typeof t.mode) : null,
    operator: operator === "airtel" || operator === "moov" ? operator : null,
    mentions: str(snap.mentions),
  };
}

/**
 * The receipt as printed (A4, black on white) and as shown on screen. The QR code leads to the public check page, which
 * says valid or voided without any personal data. A voided receipt stays readable, with its reason.
 */
export function VerifiableReceipt({ receipt }: { receipt: ReceiptPrint }) {
  const qr = qrPath(qrMatrix(receipt.verifyUrl));
  const title = t.number(receipt.number);
  const lines: [string, string | null][] = [
    [t.date, formatDayTime(new Date(receipt.issuedAt))],
    [t.participant, receipt.participant],
    [t.event, receipt.event],
    [t.category, receipt.category],
    [t.organization, receipt.organization],
    [t.amount, formatFcfa(receipt.amountFcfa)],
    [t.modeLabel, receipt.mode ? t.mode[receipt.mode] : null],
    [t.operator, receipt.operator ? messages.payments.panel[receipt.operator] : null],
    [t.reference, receipt.reference],
  ];
  return (
    <article
      aria-labelledby="receipt-title"
      className="receipt-sheet theme-day flex max-w-2xl flex-col gap-4 rounded-field border border-line bg-surface p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h2 id="receipt-title" className="text-2xl font-extrabold text-ink tabular-nums">
          {title}
        </h2>
        <svg
          role="img"
          aria-label={t.qrLabel(title)}
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          className="size-28 shrink-0"
          shapeRendering="crispEdges"
        >
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.d} fill="#000" />
        </svg>
      </div>
      {receipt.status === "voided" && (
        <div role="status" className="rounded-field border-2 border-danger p-3">
          <p className="text-lg font-extrabold uppercase">{t.voided}</p>
          <p className="break-words">
            {t.voidedLead(receipt.voidedAt ? formatDayTime(new Date(receipt.voidedAt)) : "", receipt.voidReason ?? "")}
          </p>
        </div>
      )}
      <dl className="grid grid-cols-1 gap-y-0.5 sm:grid-cols-[auto_1fr] sm:gap-x-6 sm:gap-y-2">
        {lines
          .filter((line): line is [string, string] => !!line[1])
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-sm text-muted sm:text-base">{label}</dt>
              <dd className="mb-2 font-medium break-words sm:mb-0">{value}</dd>
            </div>
          ))}
        <dt className="text-sm text-muted sm:text-base">{t.verifyCode}</dt>
        <dd className="mb-2 font-mono font-bold tracking-widest sm:mb-0">{receipt.verificationCode}</dd>
      </dl>
      <p className="text-sm text-muted">
        {t.verifyHint} <span className="break-all">{receipt.verifyUrl}</span>
      </p>
      {receipt.mentions && <p className="text-sm break-words whitespace-pre-line">{receipt.mentions}</p>}
      <p className="text-sm">{t.note}</p>
      <p className="font-bold">{t.fiscal}</p>
    </article>
  );
}
