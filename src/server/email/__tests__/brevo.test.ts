import { describe, expect, it, vi } from "vitest";
import { BrevoEmailProvider } from "../brevo";

const config = {
  apiKey: "xkeysib-test-key-0000000000",
  fromAddress: "no-reply@exemple.test",
  fromName: "Events Sporting",
};
const message = { to: "jean@exemple.test", subject: "Sujet", html: "<p>Bonjour</p>", text: "Bonjour" };

describe("BrevoEmailProvider", () => {
  it("posts the message in Brevo's format with the key in a header only", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ messageId: "<abc@brevo>" }), { status: 201 }));
    const provider = new BrevoEmailProvider({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
    const result = await provider.send(message);
    expect(result.id).toBe("<abc@brevo>");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe(config.apiKey);
    expect(String(init.body)).not.toContain(config.apiKey);
    expect(JSON.parse(String(init.body))).toMatchObject({
      sender: { email: "no-reply@exemple.test" },
      to: [{ email: "jean@exemple.test" }],
      subject: "Sujet",
    });
  });

  it("fails with the status only, never the content", async () => {
    const fetchImpl = vi.fn(async () => new Response("quota jean@exemple.test", { status: 429 }));
    const provider = new BrevoEmailProvider({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(provider.send(message)).rejects.toThrow("brevo_429");
  });
});
