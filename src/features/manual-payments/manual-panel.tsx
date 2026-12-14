"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatFcfa } from "@/lib/money";

interface Method {
  operator: "airtel" | "moov";
  receiverNumber: string;
  holderName: string;
  instructions: string | null;
}
interface Current {
  paymentId: string;
  state: "declared" | "needs_info" | "rejected" | "confirmed";
  note: string | null;
  transactionId: string;
  hasProof: boolean;
}

const names = { airtel: "Airtel Money", moov: "Moov Money" } as const;
const errors: Record<string, string> = {
  TRANSACTION_INVALIDE: "Le numéro de transaction doit avoir de 6 à 24 lettres ou chiffres.",
  TRANSACTION_DEJA_UTILISEE: "Ce numéro de transaction a déjà été utilisé. Vérifie-le dans le SMS de ton opérateur.",
  MODE_INDISPONIBLE: "Ce moyen de paiement n'est pas proposé pour cet événement.",
  TROP_DE_DEMANDES: "Trop de déclarations en peu de temps. Réessaie dans une heure.",
  DEJA_EN_COURS: "Un paiement est déjà en cours de vérification pour cette inscription.",
  DEJA_PAYE: "Cette inscription est déjà payée.",
  STATUT_INVALIDE: "Cette inscription ne peut plus être payée. Ouvre-la pour voir sa situation.",
};

/**
 * Pay by hand: pay from your own phone to the organizer's number, then declare it here (transaction id from the SMS,
 * optional screenshot). The organizer checks and confirms. The amount comes from the registration, never from here.
 */
export function ManualPaymentPanel({ registrationId, amountFcfa }: { registrationId: string; amountFcfa: number }) {
  const router = useRouter();
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const [operator, setOperator] = useState<"airtel" | "moov">("airtel");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/paiements/manuel?registrationId=${registrationId}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { methods: Method[]; current: Current | null };
      setMethods(data.methods);
      setCurrent(data.current);
      if (data.methods[0])
        setOperator((o) => (data.methods.some((m) => m.operator === o) ? o : data.methods[0]!.operator));
    } catch {
      setMethods((m) => m ?? []);
    }
  }, [registrationId]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  if (!methods || methods.length === 0) return null;
  const method = methods.find((m) => m.operator === operator) ?? methods[0]!;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("registrationId", registrationId);
    form.set("operator", operator);
    setBusy(true);
    setMessage(null);
    const url =
      current?.state === "needs_info" ? `/api/paiements/manuel/${current.paymentId}` : "/api/paiements/manuel";
    try {
      const response = await fetch(url, { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        fields?: Record<string, string>;
      };
      if (response.ok && body.ok) {
        await load();
        router.refresh();
      } else if (body.fields?.proof) {
        setMessage(
          body.fields.proof === "too_big"
            ? "La preuve dépasse 5 Mo."
            : "La preuve doit être une photo JPEG, PNG ou un PDF.",
        );
      } else {
        setMessage(errors[body.code ?? ""] ?? "La déclaration n'a pas pu être enregistrée. Réessaie.");
      }
    } catch {
      // Offline: nothing is lost, the form stays filled and can be sent again when the network is back.
      setQueued(true);
      setMessage("Pas de connexion. Garde cette page ouverte : envoie à nouveau dès que le réseau revient.");
    }
    setBusy(false);
  };

  if (current && (current.state === "declared" || current.state === "confirmed")) {
    return (
      <section aria-labelledby="mp-title" className="flex flex-col gap-2">
        <h3 id="mp-title" className="h-sub">
          Paiement déclaré
        </h3>
        <p>
          {current.state === "confirmed"
            ? "Ton paiement est confirmé."
            : "L'organisateur vérifie ton paiement. Tu seras prévu dès qu'il sera confirmé. Ta place est gardée."}
        </p>
        <p className="text-sm text-muted">
          Transaction : <span className="font-mono">{current.transactionId}</span>
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="mp-title" className="flex flex-col gap-4">
      <h3 id="mp-title" className="h-sub">
        Payer à la main avec {methods.map((m) => names[m.operator]).join(" ou ")}
      </h3>
      {current?.state === "needs_info" && (
        <p role="status" className="rounded-xl border border-line p-3 font-semibold">
          L&apos;organisateur demande : {current.note}
        </p>
      )}
      {current?.state === "rejected" && (
        <p role="status" className="rounded-xl border border-line p-3 font-semibold">
          Ton dernier paiement a été refusé : {current.note}. Tu peux déclarer un nouveau paiement.
        </p>
      )}
      {methods.length > 1 && (
        <div role="radiogroup" aria-label="Opérateur" className="flex flex-wrap gap-3">
          {methods.map((m) => (
            <label key={m.operator} className="inline-flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="op"
                className="size-5"
                checked={operator === m.operator}
                onChange={() => setOperator(m.operator)}
              />
              {names[m.operator]}
            </label>
          ))}
        </div>
      )}
      <ol className="list-decimal pl-5">
        <li>
          Envoie {formatFcfa(amountFcfa)} au <strong>{method.receiverNumber}</strong> ({method.holderName}).
        </li>
        <li>Garde le SMS de confirmation de {names[method.operator]}.</li>
        <li>Recopie le numéro de transaction ci-dessous.</li>
      </ol>
      {method.instructions && <p className="text-sm">{method.instructions}</p>}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          Numéro de transaction
          <input
            name="transactionId"
            required
            minLength={6}
            maxLength={24}
            autoComplete="off"
            defaultValue={current?.state === "needs_info" ? current.transactionId : ""}
            className="min-h-11 rounded-xl border border-line bg-transparent px-3 font-mono"
          />
        </label>
        <label className="flex flex-col gap-1">
          Capture d&apos;écran du SMS (facultatif, photo ou PDF, 5 Mo au plus)
          <input name="proof" type="file" accept="image/jpeg,image/png,application/pdf" className="min-h-11" />
        </label>
        {message && (
          <p role="alert" className="font-semibold text-danger">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy} className="self-start">
          {current?.state === "needs_info" ? "Envoyer les informations" : "J'ai payé, déclarer mon paiement"}
        </Button>
        {queued && (
          <p className="text-sm text-muted">Rien n&apos;est perdu : tes informations restent dans le formulaire.</p>
        )}
      </form>
    </section>
  );
}
