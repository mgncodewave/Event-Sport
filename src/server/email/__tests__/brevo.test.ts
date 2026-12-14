import { describe, expect, it, vi } from "vitest";
import { BrevoEmailProvider, EmailSendError } from "@/server/email/provider";

const message = { to: "jean@exemple.test", subject: "Objet", html: "<p>x</p>", text: "x" };

describe("Brevo adapter (mocked network, no real call)", () => {
  it("sends one authenticated JSON request and returns the provider id", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messageId: "<abc@brevo>" }), { status: 201 }));
    const provider = new BrevoEmailProvider(
      "fake-key-000000000000000",
      { name: "Events Sporting", email: "no-reply@exemple.test" },
      fetchMock,
    );
    await expect(provider.send(message)).resolves.toEqual({ id: "<abc@brevo>" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("fake-key-000000000000000");
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: "Events Sporting", email: "no-reply@exemple.test" },
      to: [{ email: "jean@exemple.test" }],
      subject: "Objet",
      htmlContent: "<p>x</p>",
      textContent: "x",
    });
  });

  it("throws an error that names only the status, so the outbox retries", async () => {
    const fetchMock = vi.fn(async () => new Response("quota for jean@exemple.test", { status: 429 }));
    const provider = new BrevoEmailProvider(
      "fake-key-000000000000000",
      { name: "E", email: "no-reply@exemple.test" },
      fetchMock,
    );
    const error = await provider.send(message).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EmailSendError);
    expect(String((error as Error).message)).not.toContain("jean@");
  });
});
