import { toCsv } from "@/features/payments/csv";
import { sec_registrationStatus } from "@/messages/sections/registrationStatus";
import type { Database } from "@/lib/supabase/database.types";

const messages = { registrationStatus: sec_registrationStatus } as const;

type Fn = Database["public"]["Functions"];
type Cell = string | number | boolean | null;

export const exportTypes = ["participants", "presence", "statistiques"] as const;
export type ExportType = (typeof exportTypes)[number];

/** The type of the database gate (`log_export`) for each public export type. */
export const gateTypeOf: Record<ExportType, "participants" | "attendance" | "statistics"> = {
  participants: "participants",
  presence: "attendance",
  statistiques: "statistics",
};

const SEX = { female: "Féminin", male: "Masculin" } as const;
const TICKET = { pending: "En attente", active: "Valide", used: "Utilisé", revoked: "Révoqué" } as Record<
  string,
  string
>;

export interface BuiltExport {
  header: string[];
  rows: Cell[][];
}

/** Participants: names, category, status and the masked phone. Never the full number, never a document. */
export function participantsExport(list: Fn["participants_list"]["Returns"]): BuiltExport {
  return {
    header: ["Référence", "Nom", "Prénom", "Âge", "Sexe", "Catégorie", "Statut", "Téléphone (masqué)"],
    rows: list.map((p) => [
      p.ref,
      p.last_name,
      p.first_name,
      p.age,
      SEX[p.sex],
      p.category,
      messages.registrationStatus[p.status],
      p.phone_masked,
    ]),
  };
}

/** The paper sheet of the day: the same list as the door manifest, with an empty "Présent" column to tick. */
export function attendanceExport(sheet: Fn["checkin_attendance_sheet"]["Returns"]): BuiltExport {
  return {
    header: ["Catégorie", "Nom", "Prénom", "Âge", "Référence", "Séance", "Billet", "Présent"],
    rows: sheet.map((s) => [
      s.category,
      s.last_name,
      s.first_name,
      s.age,
      s.ref,
      s.session_name,
      TICKET[s.status] ?? s.status,
      s.first_at ? "oui" : "",
    ]),
  };
}

/** Counts only: no name, no phone, no identifier (small groups are already merged by the database). */
export function statisticsExport(stats: Fn["participants_statistics"]["Returns"]): BuiltExport {
  return {
    header: ["Catégorie", "Statut", "Sexe", "Tranche d'âge", "Effectif"],
    rows: stats.map((s) => [
      s.category,
      s.status ? messages.registrationStatus[s.status] : "",
      s.sex === "female" ? "Féminin" : s.sex === "male" ? "Masculin" : s.sex,
      s.age_band,
      s.n,
    ]),
  };
}

export function exportCsv(built: BuiltExport): string {
  return toCsv(built.header, built.rows);
}
