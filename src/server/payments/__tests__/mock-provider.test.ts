import { describe, expect, it, vi } from "vitest";
import {
  MOCK_HEADERS,
  MOCK_LATE_AFTER_SECONDS,
  MOCK_SLOW_AFTER_SECONDS,
  MockProvider,
  buildMockWebhookRequest,
  mockScenarioFor,
  planDeliveries,
  type MockScenario,
} from "../mock-provider";
import { ProviderError, WebhookRejection } from "../provider";

const SECRET = "m".repeat(40);
const NOW = 1_800_000_000_000;
const URL_ = "https://app.example/api/webhooks/paiement";

function setup(clock = NOW) {
  const delivered: Request[] = [];
  let tasks: (() => Promise<void>)[] = [];
  const provider = new MockProvider({
    secret: SECRET,
    webhookUrl: URL_,
    deliver: async (request) => {
      delivered.push(request);
    },
    defer: (task) => tasks.push(task),
    sleep: async () => {},
    now: () => clock,
    newId: (() => {
      let n = 0;
      return () => `id${++n}`;
    })(),
  });
  const run = async () => {
    for (const task of tasks) await task();
    tasks = [];
  };
  return { provider, delivered, run };
}

const initiate = (provider: MockProvider, ending: string) =>
  provider.initiate({
    reference: "ES260101AAAAAAAAAA",
    amountFcfa: 5000,
    currency: "XAF",
    msisdn: `+2410711${ending}00`.slice(0, 12).replace(/.{2}$/, ending) as `+${string}`,
    operator: "airtel",
  });

describe("scenario of the mock", () => {
  it.each([
    ["01", "success"],
    ["02", "failed"],
    ["03", "expired"],
    ["04", "late"],
    ["05", "lost"],
    ["06", "duplicate"],
    ["07", "mismatch"],
    ["08", "bad_signature"],
    ["09", "slow"],
    ["99", "unavailable"],
    ["00", "success"],
    ["57", "success"],
  ])("a number ending in %s plays %s", (ending, scenario) => {
    expect(mockScenarioFor(`+24162978${ending.padStart(3, "6")}`.slice(0, 12 - 2) + ending)).toBe(scenario);
  });

  it("plans one notification for a success, a failure, a mismatch and a forged signature", () => {
    const base = { reference: "ES1", amountFcfa: 5000, providerRef: "mock-01-1-a" };
    const plan = (s: MockScenario) => planDeliveries(s, base, "evt");
    expect(plan("success")).toHaveLength(1);
    expect(plan("failed")[0]?.notification.status).toBe("FAILED");
    expect(plan("mismatch")[0]?.notification.amount).toBe(4000);
    expect(plan("bad_signature")[0]?.badSignature).toBe(true);
  });

  it("sends the SAME notification three times for a duplicate (T18)", () => {
    const list = planDeliveries("duplicate", { reference: "ES1", amountFcfa: 5000, providerRef: "p" }, "evt");
    expect(list).toHaveLength(3);
    expect(new Set(list.map((d) => d.notification.event_id)).size).toBe(1);
  });

  it("sends nothing for the cases only the clock or the reconciliation settle", () => {
    for (const s of ["expired", "late", "lost", "slow"] as const) {
      expect(planDeliveries(s, { reference: "ES1", amountFcfa: 5000, providerRef: "p" }, "evt")).toEqual([]);
    }
  });
});

describe("initiation and delivery", () => {
  it("returns a reference that carries the scenario and sends a notification the application accepts", async () => {
    const { provider, delivered, run } = setup();
    const result = await initiate(provider, "01");
    expect(result.providerRef).toMatch(/^mock-01-1800000000-id\d+$/);
    await run();
    expect(delivered).toHaveLength(1);
    const request = delivered[0]!;
    const parsed = provider.verifyAndParseWebhook(await request.text(), request.headers);
    expect(parsed).toMatchObject({
      eventId: expect.stringMatching(/^evt_/),
      reference: "ES260101AAAAAAAAAA",
      outcome: "success",
      amountFcfa: 5000,
      currency: "XAF",
    });
    expect(parsed.payload).not.toHaveProperty("msisdn");
  });

  it("refuses to start when the aggregator cannot be reached (ending 99)", async () => {
    const { provider, delivered, run } = setup();
    await expect(initiate(provider, "99")).rejects.toBeInstanceOf(ProviderError);
    await run();
    expect(delivered).toHaveLength(0);
  });

  it("delivers a forged notification that the verification then refuses (T17)", async () => {
    const { provider, delivered, run } = setup();
    await initiate(provider, "08");
    await run();
    const request = delivered[0]!;
    try {
      provider.verifyAndParseWebhook(await request.text(), request.headers);
      throw new Error("expected a rejection");
    } catch (error) {
      expect((error as WebhookRejection).reason).toBe("signature_invalid");
    }
  });

  it("verifies from the raw body: a re-serialised body no longer matches its signature", async () => {
    const { provider } = setup();
    const request = buildMockWebhookRequest({
      secret: SECRET,
      webhookUrl: URL_,
      now: () => NOW,
      notification: {
        event_id: "e",
        reference: "R",
        status: "SUCCESS",
        amount: 5000,
        currency: "XAF",
        provider_ref: null,
      },
    });
    const raw = await request.text();
    expect(provider.verifyAndParseWebhook(raw, request.headers).amountFcfa).toBe(5000);
    const reformatted = JSON.stringify(JSON.parse(raw), null, 1);
    expect(() => provider.verifyAndParseWebhook(reformatted, request.headers)).toThrow(WebhookRejection);
  });

  it("refuses a signed body that is not a notification (malformed)", async () => {
    const { provider } = setup();
    const raw = '{"hello":"world"}';
    const timestamp = String(NOW / 1000);
    const headers = new Headers();
    const { signPayload } = await import("../signature");
    headers.set(MOCK_HEADERS.timestamp, timestamp);
    headers.set(MOCK_HEADERS.signature, signPayload(SECRET, timestamp, raw));
    try {
      provider.verifyAndParseWebhook(raw, headers);
      throw new Error("expected a rejection");
    } catch (error) {
      expect((error as WebhookRejection).reason).toBe("malformed");
    }
  });
});

describe("status check of the mock (reconciliation)", () => {
  const ask = (ref: string, now = NOW) => {
    const provider = setup(now).provider;
    return provider.fetchStatus({ reference: "ES1", providerRef: ref, amountFcfa: 5000 });
  };
  const issued = Math.floor(NOW / 1000);

  it("finds a payment whose notification was lost", async () => {
    expect((await ask(`mock-05-${issued}-abc`)).outcome).toBe("success");
  });

  it("finds a late payment only after the 15 minutes", async () => {
    expect((await ask(`mock-04-${issued}-abc`, NOW + 60_000)).outcome).toBe("pending");
    expect((await ask(`mock-04-${issued}-abc`, NOW + MOCK_LATE_AFTER_SECONDS * 1000)).outcome).toBe("success");
  });

  it("finds a slow payment after 6 minutes", async () => {
    expect((await ask(`mock-09-${issued}-abc`, NOW + (MOCK_SLOW_AFTER_SECONDS - 1) * 1000)).outcome).toBe("pending");
    expect((await ask(`mock-09-${issued}-abc`, NOW + MOCK_SLOW_AFTER_SECONDS * 1000)).outcome).toBe("success");
  });

  it("reports the wrong amount of a mismatch, a refusal, and nothing for the unanswered", async () => {
    const mismatch = await ask(`mock-07-${issued}-abc`);
    expect(mismatch).toMatchObject({ outcome: "success", amountFcfa: 4000 });
    expect((await ask(`mock-02-${issued}-abc`)).outcome).toBe("failed");
    expect((await ask(`mock-03-${issued}-abc`)).outcome).toBe("pending");
    expect((await ask(`mock-08-${issued}-abc`)).outcome).toBe("pending");
  });

  it("answers pending for a reference it does not know, rather than inventing a result", async () => {
    expect((await ask("something-else")).outcome).toBe("pending");
    const provider = setup().provider;
    expect((await provider.fetchStatus({ reference: "ES1", providerRef: null, amountFcfa: 5000 })).outcome).toBe(
      "pending",
    );
  });
});

describe("no leak", () => {
  it("never keeps the payer's number in what it sends", async () => {
    const { provider, delivered, run } = setup();
    await initiate(provider, "01");
    await run();
    const body = await delivered[0]!.text();
    expect(body).not.toMatch(/\+?241|msisdn/);
    expect(vi.isMockFunction(provider.initiate)).toBe(false);
  });
});
