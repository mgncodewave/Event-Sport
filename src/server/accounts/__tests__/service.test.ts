import { describe, expect, it, vi } from "vitest";
import { accountAction } from "../schemas";
import { mapAccountError, runAccountAction } from "../service";

function fake(error: { code?: string; message?: string } | null = null) {
  const rpc = vi.fn().mockResolvedValue({ data: null, error });
  return { rpc, client: { rpc } as never };
}

describe("account actions", () => {
  it("rejects a staff role that does not exist", () => {
    expect(
      accountAction.safeParse({ action: "change_role", memberId: crypto.randomUUID(), role: "participant" }).success,
    ).toBe(false);
  });
  it("requires a reason to suspend", () => {
    expect(accountAction.safeParse({ action: "suspend", profileId: crypto.randomUUID(), reason: "x" }).success).toBe(
      false,
    );
  });
  it("sends the grant to the database function", async () => {
    const { rpc, client } = fake();
    const org = crypto.randomUUID();
    await runAccountAction(client, { action: "grant", identifier: "a@b.ga", organizationId: org, role: "finance" });
    expect(rpc).toHaveBeenCalledWith("staff_account_grant", {
      p_identifier: "a@b.ga",
      p_organization_id: org,
      p_role: "finance",
    });
  });
  it("suspends then reinstates", async () => {
    const { rpc, client } = fake();
    const id = crypto.randomUUID();
    await runAccountAction(client, { action: "suspend", profileId: id, reason: "départ" });
    await runAccountAction(client, { action: "reinstate", profileId: id });
    expect(rpc).toHaveBeenNthCalledWith(1, "staff_account_set_suspended", {
      p_profile_id: id,
      p_suspended: true,
      p_reason: "départ",
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "staff_account_set_suspended", {
      p_profile_id: id,
      p_suspended: false,
      p_reason: undefined,
    });
  });
  it("maps the database rules", () => {
    expect(mapAccountError({ code: "P0001", message: "last_admin" }).code).toBe("CONFLIT");
    expect(mapAccountError({ code: "42501", message: "cannot_change_self" }).code).toBe("INTERDIT");
    expect(mapAccountError({ code: "22023", message: "grantee_unavailable" }).code).toBe("VALIDATION");
    expect(mapAccountError({ code: "XX000" }).code).toBe("ERREUR_INTERNE");
  });
  it("throws the mapped error", async () => {
    const { client } = fake({ code: "P0001", message: "last_admin" });
    await expect(runAccountAction(client, { action: "revoke", memberId: crypto.randomUUID() })).rejects.toMatchObject({
      code: "CONFLIT",
    });
  });
});
