import { beforeEach, describe, expect, it, vi } from "vitest";

const limit = vi.fn();
vi.mock("../mfa", () => ({ limit: (...args: unknown[]) => limit(...args) }));
vi.mock("@/lib/env", () => ({ publicEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://exemple.test" }) }));

import { staffReason } from "@/server/events/page-guard";
import { requireVerifiedEmail } from "../guards";
import { sendVerificationLink } from "../email-verification";

type Client = Parameters<typeof sendVerificationLink>[0];
const clientWith = (resend: ReturnType<typeof vi.fn>) => ({ auth: { resend } }) as unknown as Client;

describe("verified e-mail of staff accounts (E3)", () => {
  beforeEach(() => limit.mockReset());

  it("sends the link to the staff sign-in page", async () => {
    const resend = vi.fn().mockResolvedValue({ error: null });
    await sendVerificationLink(clientWith(resend), "Ann@Exemple.test");
    expect(limit).toHaveBeenCalledWith(expect.anything(), "ann@exemple.test");
    const args = resend.mock.calls[0]?.[0] as { type: string; email: string; options: { emailRedirectTo: string } };
    expect(args.type).toBe("signup");
    expect(args.options.emailRedirectTo).toBe("https://exemple.test/auth/confirm?suite=%2Fstaff%2Fconnexion");
  });

  it("does not fail when the mail service refuses", async () => {
    const resend = vi.fn().mockResolvedValue({ error: { message: "x" } });
    await expect(sendVerificationLink(clientWith(resend), "a@exemple.test")).resolves.toBeUndefined();
  });

  it("the guard refuses an unverified address with its own error", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false });
    await expect(requireVerifiedEmail({ supabase: { rpc } } as never)).rejects.toMatchObject({
      code: "EMAIL_NON_VERIFIE",
    });
    rpc.mockResolvedValue({ data: true });
    await expect(requireVerifiedEmail({ supabase: { rpc } } as never)).resolves.toBeUndefined();
  });

  it("maps guard errors to the sign-in page reason", () => {
    expect(staffReason("INTERDIT")).toBe("acces");
    expect(staffReason("EMAIL_NON_VERIFIE")).toBe("email");
    expect(staffReason("SECOND_FACTEUR_REQUIS")).toBe("second_facteur");
  });
});
