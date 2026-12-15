import { describe, expect, it } from "vitest";
import { sec_help } from "@/messages/sections/help";
import { staffHelpTopicFor } from "../topic-for-path";

describe("staffHelpTopicFor", () => {
  it.each([
    ["/staff", "tableau-de-bord"],
    ["/staff/evenements", "evenements"],
    ["/staff/evenements/nouveau", "evenements"],
    ["/staff/evenements/abc/modifier", "evenements"],
    ["/staff/evenements/abc/participants", "participants"],
    ["/staff/evenements/abc/documents/r1", "documents"],
    ["/staff/documents", "documents"],
    ["/staff/evenements/abc/guichet/recu/p1", "guichet"],
    ["/staff/paiements/a-verifier", "paiements"],
    ["/staff/evenements/abc/accueil/feuille", "accueil"],
    ["/staff/evenements/abc/risques", "risques"],
    ["/staff/equipe", "equipe"],
    ["/staff/evenements/abc/equipe", "equipe"],
    ["/staff/administration/comptes", "administration"],
    ["/staff/aide", "tableau-de-bord"],
  ])("%s -> %s", (path, topic) => {
    expect(staffHelpTopicFor(path)).toBe(topic);
  });

  it("only points to topics that exist on the help page", () => {
    const ids = new Set<string>(sec_help.staff.topics.map((topic) => topic.id));
    for (const path of ["/staff", "/staff/evenements/x/risques", "/staff/connexion"]) {
      expect(ids.has(staffHelpTopicFor(path))).toBe(true);
    }
  });
});
