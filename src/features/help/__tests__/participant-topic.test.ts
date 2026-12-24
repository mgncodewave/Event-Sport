import { describe, expect, it } from "vitest";
import { sec_help } from "@/messages/sections/help";
import { participantHelpTopicFor } from "../participant-topic";

describe("participant help link", () => {
  it("opens the topic that matches the page", () => {
    expect(participantHelpTopicFor("/evenements/tournoi/inscription")).toBe("inscription");
    expect(participantHelpTopicFor("/inscriptions/abc/documents")).toBe("documents");
    expect(participantHelpTopicFor("/inscriptions/abc/billet")).toBe("billet");
    expect(participantHelpTopicFor("/profil/telephone")).toBe("telephone");
    expect(participantHelpTopicFor("/profil")).toBe("compte");
    expect(participantHelpTopicFor("/autre")).toBeNull();
  });
  it("only points to topics that exist", () => {
    const ids = sec_help.public.topics.map((topic) => topic.id) as string[];
    for (const path of ["/evenements/x/inscription", "/inscriptions", "/notifications", "/connexion", "/recus/1"]) {
      const topic = participantHelpTopicFor(path);
      expect(topic && ids.includes(topic)).toBe(true);
    }
  });
});
