"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, RadioGroup, Select } from "@/components/ui/choice";
import { FormField, Input } from "@/components/ui/form-field";
import { Dialog, DialogClose, Tabs, Toast, ToastProvider, ToastViewport } from "@/components/ui/overlays";

export function StyleguideInteractive() {
  const [toastOpen, setToastOpen] = useState(false);
  const [consent, setConsent] = useState(false);

  return (
    <ToastProvider swipeDirection="right">
      <section aria-labelledby="sg-forms" className="flex flex-col gap-5">
        <h2 id="sg-forms" className="h-sub">
          Formulaires
        </h2>
        <FormField label="Téléphone" hint="8 chiffres, sans l’indicatif +241." required>
          {(p) => <Input {...p} type="tel" inputMode="numeric" autoComplete="tel-national" />}
        </FormField>
        <FormField label="Nom" required error="Indique ton nom comme sur la pièce d’identité.">
          {(p) => <Input {...p} autoComplete="family-name" />}
        </FormField>
        <FormField label="Ville">{(p) => <Input {...p} />}</FormField>
        <FormField label="Sexe" required>
          {(p) => (
            <Select
              {...p}
              placeholder="Choisir"
              options={[
                { value: "f", label: "Féminin" },
                { value: "m", label: "Masculin" },
              ]}
            />
          )}
        </FormField>
        <RadioGroup
          legend="Mode de paiement"
          defaultValue="airtel"
          options={[
            { value: "airtel", label: "Airtel Money" },
            { value: "moov", label: "Moov Money" },
            { value: "cash", label: "Espèces au guichet", description: "Place réservée, paiement sur place." },
          ]}
        />
        <Checkbox
          label="J’accepte le règlement de l’événement."
          description="Case jamais précochée ; l’acceptation est horodatée."
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
        />
      </section>

      <section aria-labelledby="sg-overlays" className="mt-10 flex flex-col gap-4">
        <h2 id="sg-overlays" className="h-sub">
          Fenêtres, onglets et notifications
        </h2>
        <div className="flex flex-wrap gap-3">
          <Dialog
            title="Confirmer le refus"
            description="Le motif sera envoyé au parent."
            trigger={<Button variant="secondary">Ouvrir une fenêtre</Button>}
          >
            <DialogClose asChild>
              <Button block>Confirmer</Button>
            </DialogClose>
          </Dialog>
          <Button variant="secondary" onClick={() => setToastOpen(true)}>
            Afficher une notification
          </Button>
        </div>
        <Tabs
          label="Exemple d’onglets"
          defaultValue="scan"
          items={[
            { value: "scan", label: "Scanner", content: <p>Contenu de l’onglet Scanner.</p> },
            { value: "search", label: "Rechercher", content: <p>Contenu de l’onglet Rechercher.</p> },
          ]}
        />
      </section>

      <Toast
        open={toastOpen}
        onOpenChange={setToastOpen}
        tone="success"
        title="Paiement confirmé"
        description="Exemple de notification."
      />
      <ToastViewport />
    </ToastProvider>
  );
}
