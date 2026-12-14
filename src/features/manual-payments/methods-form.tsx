"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export interface MethodRow {
  operator: "airtel" | "moov";
  receiverNumber: string;
  holderName: string;
  instructions: string;
  active: boolean;
}

const labels = { airtel: "Airtel Money", moov: "Moov Money" } as const;

/** The numbers participants pay to, one per operator. */
export function MethodsForm({ eventId, rows }: { eventId: string; rows: MethodRow[] }) {
  const router = useRouter();
  const [state, setState] = useState(rows);
  const [message, setMessage] = useState<string | null>(null);

  const save = async (row: MethodRow) => {
    setMessage(null);
    const response = await fetch("/api/paiements/methodes", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId, ...row }),
    });
    if (response.ok) {
      setMessage(`${labels[row.operator]} enregistré.`);
      router.refresh();
    } else setMessage("L'enregistrement a échoué. Vérifie le numéro et le nom du titulaire.");
  };

  return (
    <div className="flex flex-col gap-4">
      {message && (
        <p role="status" className="font-semibold">
          {message}
        </p>
      )}
      {state.map((row, i) => (
        <form
          key={row.operator}
          className="flex flex-col gap-3 rounded-2xl border border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save(row);
          }}
        >
          <h3 className="font-semibold">{labels[row.operator]}</h3>
          <label className="flex flex-col gap-1 text-sm">
            Numéro de réception
            <input
              className="min-h-11 rounded-xl border border-line bg-transparent px-3"
              value={row.receiverNumber}
              inputMode="tel"
              maxLength={24}
              onChange={(e) =>
                setState((s) => s.map((r, j) => (j === i ? { ...r, receiverNumber: e.target.value } : r)))
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Nom du titulaire
            <input
              className="min-h-11 rounded-xl border border-line bg-transparent px-3"
              value={row.holderName}
              maxLength={80}
              onChange={(e) => setState((s) => s.map((r, j) => (j === i ? { ...r, holderName: e.target.value } : r)))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Consigne pour le participant (facultatif)
            <input
              className="min-h-11 rounded-xl border border-line bg-transparent px-3"
              value={row.instructions}
              maxLength={400}
              onChange={(e) => setState((s) => s.map((r, j) => (j === i ? { ...r, instructions: e.target.value } : r)))}
            />
          </label>
          <label className="inline-flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={row.active}
              onChange={(e) => setState((s) => s.map((r, j) => (j === i ? { ...r, active: e.target.checked } : r)))}
            />
            Proposer ce moyen de paiement
          </label>
          <Button type="submit" size="sm" className="self-start">
            Enregistrer
          </Button>
        </form>
      ))}
    </div>
  );
}
