import { describe, expect, it } from "vitest";
import { teamAction } from "../schemas";
import { mapTeamError, temporaryPassword } from "../service";

describe("team service", () => {
  it("generates 16-character passwords without look-alike characters", () => {
    const a = temporaryPassword();
    expect(a).toHaveLength(16);
    expect(a).not.toMatch(/[01OlI]/);
    expect(temporaryPassword()).not.toBe(a);
  });
  it("maps the last-manager guard to a conflict", () => {
    expect(mapTeamError({ code: "P0001", message: "last_manager" }).code).toBe("CONFLIT");
  });
  it("maps an unknown grantee to a neutral validation error", () => {
    expect(mapTeamError({ code: "22023", message: "grantee_unavailable" }).code).toBe("VALIDATION");
  });
  it("refuses platform_admin and door_agent as grantable roles", () => {
    const base = { action: "add", organizationId: crypto.randomUUID(), email: "a@b.ga" };
    expect(teamAction.safeParse({ ...base, role: "platform_admin" }).success).toBe(false);
    expect(teamAction.safeParse({ ...base, role: "door_agent" }).success).toBe(false);
    expect(teamAction.safeParse({ ...base, role: "finance" }).success).toBe(true);
  });
});
