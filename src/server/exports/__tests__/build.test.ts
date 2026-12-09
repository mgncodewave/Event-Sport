import { describe, expect, it } from "vitest";
import { attendanceExport, exportCsv, participantsExport, statisticsExport } from "../build";

describe("exports", () => {
  it("participants: masked phone, French labels, nothing else", () => {
    const built = participantsExport([
      {
        registration_id: "r1",
        ref: "INS-AAAA0001",
        last_name: "Mba",
        first_name: "Éloïse",
        age: 30,
        sex: "female",
        category: "Adultes",
        status: "paid",
        phone_masked: "+241 66 •• •• 06",
        total: 1,
      },
    ]);
    expect(built.header).toEqual([
      "Référence",
      "Nom",
      "Prénom",
      "Âge",
      "Sexe",
      "Catégorie",
      "Statut",
      "Téléphone (masqué)",
    ]);
    expect(built.rows[0]).toEqual([
      "INS-AAAA0001",
      "Mba",
      "Éloïse",
      30,
      "Féminin",
      "Adultes",
      "Payée",
      "+241 66 •• •• 06",
    ]);
    expect(exportCsv(built)).toContain("+241 66 •• •• 06");
  });

  it("attendance sheet: a column to tick, ticked when already scanned", () => {
    const built = attendanceExport([
      {
        category: "Adultes",
        last_name: "Mba",
        first_name: "Jean",
        age: 30,
        ref: "INS-1",
        session_name: "Samedi",
        status: "active",
        first_at: null,
      },
      {
        category: "Adultes",
        last_name: "Obiang",
        first_name: "Paul",
        age: 31,
        ref: "INS-2",
        session_name: "Samedi",
        status: "used",
        first_at: "2026-12-12T09:00:00Z",
      },
    ]);
    expect(built.rows.map((r) => r[7])).toEqual(["", "oui"]);
    expect(built.rows[0]?.[6]).toBe("Valide");
  });

  it("statistics: counts only, no identifier column", () => {
    const built = statisticsExport([
      { category: "Adultes", status: "paid", sex: "male", age_band: "18-34", n: 12 },
      { category: "autres", status: null, sex: "-", age_band: "-", n: 2 },
    ]);
    expect(built.header).toEqual(["Catégorie", "Statut", "Sexe", "Tranche d'âge", "Effectif"]);
    expect(built.rows[1]).toEqual(["autres", "", "-", "-", 2]);
  });

  it("a cell that looks like a formula is neutralised", () => {
    const built = participantsExport([
      {
        registration_id: "r",
        ref: "INS-1",
        last_name: '=HYPERLINK("x")',
        first_name: "A",
        age: 20,
        sex: "male",
        category: "C",
        status: "paid",
        phone_masked: null,
        total: 1,
      },
    ]);
    expect(exportCsv(built)).toContain("'=HYPERLINK");
  });
});
