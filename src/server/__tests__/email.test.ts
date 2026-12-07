import { describe, expect, it } from "vitest";
import { signWebhook } from "@/lib/standard-webhooks";
import { maskEmail, MockEmailProvider } from "@/server/email/provider";
import { handleSendEmailHook, type SendEmailHookDeps } from "@/server/email/send-hook";
import { loginCodeEmail } from "@/server/email/templates";

const secret = "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5";

async function signed(body: unknown) {
  const raw = JSON.stringify(body);
  const at = Math.floor(Date.now() / 1000);
  const headers = new Headers({
    "webhook-id": "msg_x",
    "webhook-timestamp": String(at),
    "webhook-signature": await signWebhook(secret, "msg_x", at, raw),
  });
  return { headers, raw };
}

function deps(overrides: Partial<SendEmailHookDeps> = {}) {
  const provider = new MockEmailProvider([]);
  const recorded: string[] = [];
  const d: SendEmailHookDeps = {
    secret,
    provider,
    appUrl: "http://127.0.0.1:3000/",
    pepper: "fake-pepper-for-unit-tests-000000000000",
    recordSend: async (hash) => void recorded.push(hash),
    ...overrides,
  };
  return { d, provider, recorded };
}

const payload = (email: string, action = "magiclink", token = "654321") => ({
  user: { id: "u1", email },
  email_data: { token, email_action_type: action, token_hash: "x", redirect_to: "", site_url: "" },
});

describe("sign-in code e-mail template", () => {
  it("shows the code, its validity, the warning, the organisation, and no sign-in link", () => {
    const mail = loginCodeEmail("moi@exemple.test", { code: "123456", appUrl: "http://127.0.0.1:3000/" });
    expect(mail.subject).toBe("123456 est ton code Events Sporting");
    for (const digit of "123456") expect(mail.html).toContain(`>${digit}</div>`);
    expect(mail.html).toContain("10 minutes");
    expect(mail.html).toContain("Ne communique jamais ce code");
    expect(mail.html).toContain("http://127.0.0.1:3000/brand/badge-96.png");
    expect(mail.html).not.toMatch(/Sporting 241/);
    expect(mail.html).toContain('lang="fr"');
    // Only links: WhatsApp help. Never a link that signs the person in (phishing pattern, doc 09 §6.1).
    const links = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual([expect.stringMatching(/^https:\/\/wa\.me\/24162978604\?text=/)]);
    expect(mail.text).toContain("123456");
    expect(mail.text).not.toMatch(/<[a-z]/i);
  });

  it("refuses anything but a 6-digit code", () => {
    expect(() => loginCodeEmail("moi@exemple.test", { code: "12345", appUrl: "http://x" })).toThrow();
  });

  it("masks addresses in logs", () => {
    expect(maskEmail("richard@exemple.test")).toBe("ri•••@exemple.test");
  });
});

describe("Send Email hook", () => {
  it("sends the designed e-mail to the normalized address and records the send (hashed)", async () => {
    const { d, provider, recorded } = deps();
    const { headers, raw } = await signed(payload("Moi@Exemple.test"));
    const result = await handleSendEmailHook(d, headers, raw);
    expect(result.status).toBe(200);
    const [mail] = provider.messagesFor("moi@exemple.test");
    expect(mail?.subject).toContain("654321");
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).not.toContain("moi");
  });

  it("handles the first code of a new account (signup) the same way", async () => {
    const { d, provider } = deps();
    const { headers, raw } = await signed(payload("nouveau@exemple.test", "signup"));
    expect((await handleSendEmailHook(d, headers, raw)).status).toBe(200);
    expect(provider.messagesFor("nouveau@exemple.test")).toHaveLength(1);
  });

  it("rejects an unsigned call", async () => {
    const { d, provider } = deps();
    const result = await handleSendEmailHook(d, new Headers(), JSON.stringify(payload("moi@exemple.test")));
    expect(result.status).toBe(401);
    expect(provider.messagesFor("moi@exemple.test")).toHaveLength(0);
  });

  it("refuses e-mail kinds the platform does not use (recovery link, invitation)", async () => {
    const { d } = deps();
    const { headers, raw } = await signed(payload("moi@exemple.test", "recovery"));
    expect((await handleSendEmailHook(d, headers, raw)).status).toBe(400);
  });
});
