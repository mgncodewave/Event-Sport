import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Skeleton } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { SportScene } from "@/components/ui/sport-scene";
import { Stadium } from "@/components/ui/stadium";
import { StatusBadge, type RegistrationStatus } from "@/components/ui/status-badge";
import { formatFcfa } from "@/lib/money";
import { sec_styleguide } from "@/messages/sections/styleguide";
import { sec_registrationStatus } from "@/messages/sections/registrationStatus";
import { sec_ui } from "@/messages/sections/ui";
import { StyleguideInteractive } from "./interactive";

const messages = { styleguide: sec_styleguide, registrationStatus: sec_registrationStatus, ui: sec_ui } as const;

export const metadata: Metadata = {
  title: messages.styleguide.title,
  robots: { index: false, follow: false },
};

/** Blocking dynamic route: the production check runs per request (internal page, no need for a static shell). */
export const instant = false;

const statuses = Object.keys(messages.registrationStatus) as RegistrationStatus[];

const sampleRows = [
  { id: "1", name: "Exemple A", category: "U16 à U18", amount: 5000, status: "validated" as const },
  { id: "2", name: "Exemple B", category: "Seniors", amount: 10000, status: "pending_payment" as const },
];

const swatches = [
  ["navy", "#000C30"],
  ["green", "#00873A"],
  ["gold", "#FCAB0A"],
  ["royal", "#003A9B"],
  ["cta", "#FFC72C"],
  ["mist", "#F2F5FB"],
  ["danger", "#B42318"],
  ["warning", "#8A5A00"],
] as const;

/** Internal page (not indexed, 404 in production). Fake data only, clearly labelled "Exemple". */
export default async function StyleguidePage() {
  await connection();
  if (process.env.APP_ENV === "production") notFound();

  return (
    <div className="min-h-dvh bg-surface">
      <main id="contenu" className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-10">
        <header>
          <h1 className="h-section">{messages.styleguide.title}</h1>
          <p className="mt-4 text-muted">{messages.styleguide.intro}</p>
        </header>

        <section aria-labelledby="sg-colors">
          <h2 id="sg-colors" className="h-sub mb-3">
            Couleurs
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {swatches.map(([name, hex]) => (
              <li key={name} className="overflow-hidden rounded-field border border-line">
                <span aria-hidden className="block h-14" style={{ background: hex }} />
                <span className="block px-3 py-2 text-sm">
                  <strong>{name}</strong> {hex}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="sg-type">
          <h2 id="sg-type" className="h-sub mb-3">
            Typographie
          </h2>
          <p className="h-hero">Weekend Cup</p>
          <p className="h-section mt-2">Titre de section</p>
          <p className="h-sub mt-2">Sous-titre</p>
          <p className="mt-2">Corps de texte Poppins Regular, 16 px minimum, interligne 1,6.</p>
          <p className="mt-2">Montant : {formatFcfa(5000)}</p>
        </section>

        <section aria-labelledby="sg-buttons">
          <h2 id="sg-buttons" className="h-sub mb-3">
            Boutons
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button>S’inscrire</Button>
            <Button variant="secondary">Voir le règlement</Button>
            <Button variant="ghost">Modifier</Button>
            <Button variant="danger">Refuser</Button>
            <Button loading>Paiement</Button>
            <Button disabled>Indisponible</Button>
            <Button size="sm" variant="secondary">
              Petit
            </Button>
          </div>
        </section>

        <section aria-labelledby="sg-badges">
          <h2 id="sg-badges" className="h-sub mb-3">
            Statuts d’inscription
          </h2>
          <ul className="flex flex-wrap gap-2">
            {statuses.map((s) => (
              <li key={s}>
                <StatusBadge status={s} />
              </li>
            ))}
          </ul>
        </section>

        <StyleguideInteractive />

        <section aria-labelledby="sg-table">
          <h2 id="sg-table" className="h-sub mb-3">
            Tableau (cartes sur mobile)
          </h2>
          <DataTable
            caption="Participants d’exemple"
            rows={sampleRows}
            rowKey={(r) => r.id}
            columns={[
              { key: "name", header: "Nom", cell: (r) => r.name },
              { key: "category", header: "Catégorie", cell: (r) => r.category },
              { key: "amount", header: "Montant", numeric: true, cell: (r) => formatFcfa(r.amount) },
              { key: "status", header: "Statut", cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </section>

        <section aria-labelledby="sg-misc" className="grid gap-4 md:grid-cols-2">
          <h2 id="sg-misc" className="sr-only">
            Cartes, squelettes et état vide
          </h2>
          <Card>
            <p className="h-sub">Carte</p>
            <p className="mt-1 text-muted">Rayon 14 px, ombre douce.</p>
          </Card>
          <Card aria-busy="true">
            <p className="sr-only">{messages.ui.loading}</p>
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-5/6" />
          </Card>
          <div className="md:col-span-2">
            <EmptyState title="Aucune inscription" description="Les inscriptions apparaîtront ici." />
          </div>
        </section>
        <section aria-labelledby="sg-sport">
          <h2 id="sg-sport" className="h-sub mb-3">
            Décor sportif animé
          </h2>
          <p className="mb-3 max-w-prose text-muted">
            Derrière toutes les pages : sur fond sombre (accueil, connexions, cadre de l’espace équipe) et, très
            discret, sur le papier clair. Coupé avec « réduire les animations ».
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Stadium sports className="h-80 rounded-card">
              <span className="sr-only">Exemple sur fond sombre</span>
            </Stadium>
            <div className="paper relative isolate h-80 overflow-hidden rounded-card border border-line">
              <SportScene tone="light" />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
