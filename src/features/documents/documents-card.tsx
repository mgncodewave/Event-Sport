import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { sec_documents } from "@/messages/sections/documents";
import type { DocumentSlot } from "@/server/documents/queries";

const messages = { documents: sec_documents } as const;

const t = messages.documents;

/**
 * The line about documents on a registration file: how many are validated, what is left, one button to the deposit
 * page. Shown from the moment a place is held (a deposit can be made before paying, the review waits for payment).
 */
export function DocumentsCard({
  registrationId,
  slots,
  beforePayment,
}: {
  registrationId: string;
  slots: DocumentSlot[];
  beforePayment: boolean;
}) {
  if (slots.length === 0) return null; // nothing asked for this person, nothing to show
  const approved = slots.filter((slot) => slot.status === "approved").length;
  const refused = slots.filter((slot) => slot.status === "rejected").length;
  const missing = slots.filter((slot) => slot.status === null).length;
  const finished = approved === slots.length;

  const note = finished
    ? t.allDone
    : refused > 0
      ? t.card.refused(refused)
      : missing > 0
        ? t.card.toSend(missing)
        : beforePayment
          ? t.card.early
          : t.card.reviewing;

  return (
    <Card className="flex flex-col gap-3" data-testid="documents-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h-sub flex items-center gap-2">
          <FileCheck2 aria-hidden className="size-5 text-forest" />
          {t.card.title}
        </h2>
        <p className="text-sm font-bold text-ink" data-testid="documents-progress">
          {t.openFile(approved, slots.length)}
        </p>
      </div>
      <p className="text-muted">{note}</p>
      {missing > 0 && beforePayment && <p className="text-sm text-muted">{t.card.early}</p>}
      {!finished && (
        <Button asChild variant={refused > 0 || missing > 0 ? "primary" : "secondary"} className="self-start">
          <Link href={`/inscriptions/${registrationId}/documents`}>
            {refused > 0 || missing > 0 ? t.card.deposit : t.card.follow}
          </Link>
        </Button>
      )}
    </Card>
  );
}
