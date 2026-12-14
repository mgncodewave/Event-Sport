"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatFcfa } from "@/lib/money";

export interface QueueRow {
  paymentId: string;
  person: string;
  operator: string;
  amountFcfa: number;
  transactionId: string;
  payerMasked: string | null;
  state: string;
  declaredAt: string;
  hasProof: boolean;
  reviewNote: string | null;
  own: boolean;
}

const stateLabels: Record<string, string> = {
  declared: "À vérifier",
  needs_info: "Informations demandées",
  confirmed: "Confirmé",
  rejected: "Refusé",
};
const operatorLabels: Record<string, string> = { airtel: "Airtel Money", moov: "Moov Money" };

/** The organizer's list of declared payments: look at the proof, then confirm, refuse or ask for more. */
export function ReviewQueue({ rows }: { rows: QueueRow[] }) {
  const router = useRouter();
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const openProof = async (paymentId: string) => {
    const response = await fetch(`/api/paiements/${paymentId}/preuve`, { cache: "no-store" });
    if (!response.ok) return setMessage("La preuve n'est pas disponible.");
    const { url } = (await response.json()) as { url: string };
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const decide = async (paymentId: string, decision: "confirm" | "reject" | "needs_info") => {
    setBusy(paymentId);
    setMessage(null);
    const response = await fetch(`/api/paiements/manuel/${paymentId}/revue`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision, note: note[paymentId] || undefined }),
    });
    const body = (await response.json().catch(() => ({}))) as { ok?: boolean; code?: string };
    setBusy(null);
    if (response.ok && body.ok) return router.refresh();
    setMessage(
      body.code === "MOTIF_REQUIS"
        ? "Écris un motif d'au moins 3 caractères."
        : body.code === "AUTO_VALIDATION_INTERDITE"
          ? "Tu ne peux pas valider un paiement que tu as déclaré toi-même."
          : body.code === "DEJA_TRAITE"
            ? "Ce paiement a déjà été traité."
            : "L'action n'a pas pu être enregistrée. Réessaie.",
    );
  };

  if (rows.length === 0) return <p>Aucun paiement déclaré pour le moment.</p>;
  return (
    <div className="flex flex-col gap-4">
      {message && (
        <p role="alert" className="font-semibold text-danger">
          {message}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.paymentId} className="rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">
                {row.person} · {formatFcfa(row.amountFcfa)}
              </p>
              <p className="text-sm font-semibold">{stateLabels[row.state] ?? row.state}</p>
            </div>
            <p className="text-sm text-muted">
              {operatorLabels[row.operator] ?? row.operator} · transaction{" "}
              <span className="font-mono">{row.transactionId}</span>
              {row.payerMasked ? ` · ${row.payerMasked}` : ""}
            </p>
            {row.reviewNote && <p className="mt-1 text-sm">Motif : {row.reviewNote}</p>}
            {row.state === "declared" && (
              <div className="mt-3 flex flex-col gap-3">
                {row.hasProof && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => void openProof(row.paymentId)}>
                    Voir la preuve
                  </Button>
                )}
                {row.own ? (
                  <p className="text-sm text-muted">Tu as déclaré ce paiement : une autre personne doit le vérifier.</p>
                ) : (
                  <>
                    <label className="flex flex-col gap-1 text-sm">
                      Motif (obligatoire pour refuser ou demander des informations)
                      <input
                        className="min-h-11 rounded-xl border border-line bg-transparent px-3"
                        value={note[row.paymentId] ?? ""}
                        maxLength={300}
                        onChange={(e) => setNote((n) => ({ ...n, [row.paymentId]: e.target.value }))}
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy === row.paymentId}
                        onClick={() => void decide(row.paymentId, "confirm")}
                      >
                        Confirmer
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy === row.paymentId}
                        onClick={() => void decide(row.paymentId, "needs_info")}
                      >
                        Demander des informations
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy === row.paymentId}
                        onClick={() => void decide(row.paymentId, "reject")}
                      >
                        Refuser
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
