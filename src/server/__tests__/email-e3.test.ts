import { describe, expect, it } from "vitest";
import { signWebhook } from "@/lib/standard-webhooks";
import { MockEmailProvider } from "@/server/email/provider";
import { confirmLink, handleSendEmailHook, type SendEmailHookDeps } from "@/server/email/send-hook";
import { authLinkEmail } from "@/server/email/templates";

const secret = "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5";

async function send(body: unknown) {
  const raw = JSON.stringify(body);
  const at = Math.floor(Date.now() / 1000);
  const headers = new Headers({
    "webhook-id": "msg_e3",
    "webhook-timestamp": String(at),
    "webhook-signature": await signWebhook(secret, "msg_e3", at, raw),
  });
  const provider = new MockEmailProvider([]);
  const d: SendEmailHookDeps = {
    secret,
    provider,
    appUrl: "http://127.0.0.1:3000/",
    pepper: "fake-pepper-for-unit-tests-000000000000",
    recordSend: async () => undefined,
  };
  return { result: await handleSendEmailHook(d, headers, raw), provider };
}

describe("E3 confirmation links (send-email hook)", () => {
  it("an organizer sign-up gets a link, not a code; the link carries the hash only", async () => {
    const { result, provider } = await send({
      user: { id: "u1", email: "club@exemple.test", user_metadata: { signup_kind: "organizer" } },
      email_data: { token: "123456", token_hash: "hash-abc", email_action_type: "signup" },
    });
    expect(result.status).toBe(200);
    const [mail] = provider.messagesFor("club@exemple.test");
    expect(mail?.subject).toBe("Confirmez votre adresse e-mail");
    expect(mail?.text).toContain("/auth/confirm?token_hash=hash-abc&type=signup&espace=organisateur");
    expect(mail?.text).not.toContain("123456");
    expect(mail?.html).not.toContain("club@exemple.test?");
  });

  it("a participant sign-up still gets the 6-digit code", async () => {
    const { provider } = await send({
      user: { id: "u2", email: "jeune@exemple.test" },
      email_data: { token: "654321", token_hash: "h", email_action_type: "signup" },
    });
    expect(provider.messagesFor("jeune@exemple.test")[0]?.text).toContain("654321");
  });

  it("a change of address warns the current address and asks the new one to confirm", async () => {
    const { result, provider } = await send({
      user: { id: "u3", email: "ancien@exemple.test", new_email: "nouveau@exemple.test" },
      email_data: {
        token: "111111",
        token_hash: "h-new",
        token_hash_new: "h-current",
        email_action_type: "email_change",
      },
    });
    expect(result.status).toBe(200);
    const old = provider.messagesFor("ancien@exemple.test")[0];
    const fresh = provider.messagesFor("nouveau@exemple.test")[0];
    expect(old?.subject).toBe("Demande de changement de votre adresse e-mail");
    expect(old?.text).toContain("token_hash=h-current&type=email_change");
    expect(old?.text).toContain("Si ce n'est pas vous");
    expect(fresh?.text).toContain("token_hash=h-new&type=email_change");
  });

  it("escapes what it shows and links only to our own confirmation page", () => {
    const link = confirmLink("https://app.exemple.test", "a&b<c", "signup");
    expect(link.startsWith("https://app.exemple.test/auth/confirm?")).toBe(true);
    expect(new URL(link).searchParams.get("token_hash")).toBe("a&b<c");
    const mail = authLinkEmail("x@exemple.test", "signup", link);
    expect(mail.html).not.toContain("a&b<c");
  });
});
