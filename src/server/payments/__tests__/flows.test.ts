import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { MemoryRateLimiter } from "@/lib/rate-limit";
import type { PaymentsDb } from "../db";
import { checkPaymentNow, handleNotification, initiatePayment, reconcilePayments, type PaymentDeps } from "../flows";
import { MockProvider, buildMockWebhookRequest } from "../mock-provider";

const SECRET = "f".repeat(40);
const NOW = 1_800_000_000_000;
const ok = <T>(data: T) => ({ data, error: null });
const PHONE = "+24166000001" as const;

function fakeDb(over: Partial<PaymentsDb> = {}): PaymentsDb {
  return {
    createPayment: vi.fn(async () =>
      ok({
        ok: true,
        code: "OK",
        payment_id: "pay-1",
        unique_reference: "ES260101AAAAAAAAAA",
        amount_fcfa: 5000,
        expires_at: "2026-12-03T12:15:00Z",
      }),
    ),
    confirmFree: vi.fn(async () => ok({ ok: true, code: "OK", payment_id: "pay-free" })),
    recordCash: vi.fn(async () =>
      ok({ ok: true, code: "OK", payment_id: "pay-cash", receipt_number: 1, amount_fcfa: 5000 }),
    ),
    ownPayment: vi.fn(async () =>
      ok({
        id: "pay-1",
        registration_id: "reg-1",
        status: "pending" as const,
        mode: "mobile_money" as const,
        operator: "airtel" as const,
        amount_fcfa: 5000,
        expires_at: "2026-12-03T12:15:00Z",
        confirmed_at: null,
        late: false,
        failure_code: null,
        payer_masked: "+241 66 •• •• 01",
        unique_reference: "ES260101AAAAAAAAAA",
        provider_ref: `mock-05-${Math.floor(NOW / 1000)}-abc`,
        created_at: "2026-12-03T12:00:00Z",
      }),
    ),
    recordInitiation: vi.fn(async () => ok(null)),
    applyWebhook: vi.fn(async () => ok({ decision: "confirmed", payment_id: "pay-1" })),
    applyStatusCheck: vi.fn(async () => ok({ decision: "confirmed", payment_id: "pay-1" })),
    toReconcile: vi.fn(async () => ok([])),
    expirePending: vi.fn(async () => ok(0)),
    recordRejection: vi.fn(async () => ok({ alert: false })),
    ...over,
  };
}

function setup(over: Partial<PaymentsDb> = {}, clock = NOW) {
  const db = fakeDb(over);
  const delivered: Request[] = [];
  const tasks: (() => Promise<void>)[] = [];
  const provider = new MockProvider({
    secret: SECRET,
    webhookUrl: "https://app.example/api/webhooks/paiement",
    deliver: async (request) => {
      delivered.push(request);
    },
    defer: (task) => tasks.push(task),
    sleep: async () => {},
    now: () => clock,
  });
  const deps: PaymentDeps = { db, provider, limiter: new MemoryRateLimiter(() => clock), pepper: "p".repeat(32) };
  const flush = async () => {
    for (const task of tasks.splice(0)) await task();
  };
  return { db, deps, provider, delivered, flush };
}

const refusedWith = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a refusal");
};

const start = (deps: PaymentDeps, msisdn: `+${string}` = PHONE, userId = "user-1") =>
  initiatePayment(deps, { userId, registrationId: "reg-1", operator: "airtel", msisdn });

describe("initiation (S07)", () => {
  it("creates the payment from the database's figures, asks the provider and records its reference", async () => {
    const { db, deps, delivered, flush } = setup();
    const result = await start(deps);
    expect(result).toMatchObject({ ok: true, paymentId: "pay-1", amountFcfa: 5000, reused: false });
    expect(result).toMatchObject({ payerMasked: "+241 66 •• •• 01" });
    expect(db.createPayment).toHaveBeenCalledWith({
      registrationId: "reg-1",
      operator: "airtel",
      payerMasked: "+241 66 •• •• 01",
      provider: "mock",
    });
    expect(db.recordInitiation).toHaveBeenCalledWith(
      expect.objectContaining({ paymentId: "pay-1", failed: false, providerRef: expect.stringMatching(/^mock-01-/) }),
    );
    await flush();
    expect(delivered).toHaveLength(1);
  });

  it("never gives the provider an amount other than the database's", async () => {
    const { deps, provider } = setup();
    const spy = vi.spyOn(provider, "initiate");
    await start(deps);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ reference: "ES260101AAAAAAAAAA", amountFcfa: 5000, currency: "XAF" }),
    );
  });

  it("shows a payment already waiting for the phone instead of starting a second one", async () => {
    const { deps, provider } = setup({
      createPayment: vi.fn(async () =>
        ok({
          ok: true,
          code: "DEJA_EN_COURS",
          payment_id: "pay-1",
          unique_reference: "ES260101AAAAAAAAAA",
          amount_fcfa: 5000,
          expires_at: "2026-12-03T12:15:00Z",
        }),
      ),
    });
    const spy = vi.spyOn(provider, "initiate");
    expect(await start(deps)).toMatchObject({ ok: true, reused: true });
    expect(spy).not.toHaveBeenCalled();
  });

  it.each(["DEJA_PAYE", "STATUT_INVALIDE", "RESERVATION_EXPIREE", "GRATUIT", "ECART_EN_COURS"])(
    "passes the refusal %s of the database on, without calling the provider",
    async (code) => {
      const { deps, provider } = setup({
        createPayment: vi.fn(async () =>
          ok({ ok: false, code, payment_id: null, unique_reference: null, amount_fcfa: null, expires_at: null }),
        ),
      });
      const spy = vi.spyOn(provider, "initiate");
      expect(await start(deps)).toEqual({ ok: false, code });
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it("closes the payment as failed at once when the request cannot leave, so the participant can retry", async () => {
    const { db, deps } = setup();
    const result = await start(deps, "+24166000099");
    expect(result).toEqual({ ok: false, code: "INITIATION_ECHOUEE" });
    expect(db.recordInitiation).toHaveBeenCalledWith(
      expect.objectContaining({ paymentId: "pay-1", failed: true, failureCode: "provider_unavailable" }),
    );
  });

  it("limits a payer's number to 3 requests an hour (a flood towards somebody's phone)", async () => {
    const { deps } = setup();
    for (let i = 0; i < 3; i++) await start(deps, PHONE, `user-${i}`);
    const refused = await refusedWith(start(deps, PHONE, "user-9"));
    expect(refused.code).toBe("TROP_DE_REQUETES");
  });

  it("limits an account to 10 requests a day, whatever the numbers", async () => {
    const { deps } = setup();
    for (let i = 0; i < 10; i++) await start(deps, `+2416600${String(1000 + i * 7).padStart(4, "0")}`, "user-1");
    expect((await refusedWith(start(deps, "+24166005555", "user-1"))).code).toBe("TROP_DE_REQUETES");
  });

  it("turns a missing file and a missing session into the uniform errors", async () => {
    const missing = setup({
      createPayment: vi.fn(async () => ({ data: null, error: { code: "P0002", message: "x" } })),
    });
    expect((await refusedWith(start(missing.deps))).code).toBe("INTROUVABLE");
    const anon = setup({ createPayment: vi.fn(async () => ({ data: null, error: { code: "42501", message: "x" } })) });
    expect((await refusedWith(start(anon.deps))).code).toBe("NON_AUTHENTIFIE");
    const broken = setup({
      createPayment: vi.fn(async () => ({ data: null, error: { code: "XX000", message: "secret detail" } })),
    });
    const error = await refusedWith(start(broken.deps));
    expect(error.code).toBe("ERREUR_INTERNE");
    expect(error.message).not.toContain("secret detail");
  });
});

async function notify(
  provider: MockProvider,
  over: { badSignature?: boolean; amount?: number; status?: "SUCCESS" | "FAILED"; id?: string } = {},
) {
  const request = buildMockWebhookRequest({
    secret: SECRET,
    webhookUrl: "https://app.example/api/webhooks/paiement",
    now: () => NOW,
    badSignature: over.badSignature,
    notification: {
      event_id: over.id ?? "evt_1",
      reference: "ES260101AAAAAAAAAA",
      status: over.status ?? "SUCCESS",
      amount: over.amount ?? 5000,
      currency: "XAF",
      provider_ref: "mock-01-1-a",
    },
  });
  return { raw: await request.text(), headers: request.headers };
}

describe("notification (doc 09 §8.2)", () => {
  it("applies a genuine notification once and answers 200", async () => {
    const { db, deps, provider } = setup();
    const { raw, headers } = await notify(provider);
    expect(await handleNotification(deps, raw, headers, () => NOW)).toEqual({ status: 200, body: { received: true } });
    expect(db.applyWebhook).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "mock",
        eventId: "evt_1",
        reference: "ES260101AAAAAAAAAA",
        outcome: "success",
        amountFcfa: 5000,
        currency: "XAF",
      }),
    );
    expect(db.recordRejection).not.toHaveBeenCalled();
  });

  it("hands the same notification received 5 times to the database each time, which keeps one effect (T18)", async () => {
    const decisions = ["confirmed", "duplicate", "duplicate", "duplicate", "duplicate"];
    const seen: string[] = [];
    const { deps, provider } = setup({
      applyWebhook: vi.fn(async (input) => {
        const decision = seen.includes(input.eventId) ? "duplicate" : "confirmed";
        seen.push(input.eventId);
        return ok({ decision, payment_id: "pay-1" });
      }),
    });
    const { raw, headers } = await notify(provider);
    const results = [];
    for (let i = 0; i < 5; i++) results.push((await handleNotification(deps, raw, headers, () => NOW)).status);
    expect(results).toEqual([200, 200, 200, 200, 200]);
    expect(decisions.filter((d) => d === "confirmed")).toHaveLength(1);
    expect(seen.filter((id) => id === "evt_1")).toHaveLength(5);
  });

  it.each([["a forged signature", { badSignature: true }, "signature_invalid"]])(
    "refuses %s, journals it and applies nothing (T17)",
    async (_label, over, reason) => {
      const { db, deps, provider } = setup();
      const { raw, headers } = await notify(provider, over);
      expect(await handleNotification(deps, raw, headers, () => NOW)).toEqual({
        status: 401,
        body: { received: false },
      });
      expect(db.recordRejection).toHaveBeenCalledWith("mock", reason);
      expect(db.applyWebhook).not.toHaveBeenCalled();
    },
  );

  it("refuses a missing signature and a stale timestamp, each with its own reason", async () => {
    const { db, deps, provider } = setup();
    const { raw, headers } = await notify(provider);
    const unsigned = new Headers(headers);
    unsigned.delete("x-mock-signature");
    await handleNotification(deps, raw, unsigned, () => NOW);
    await handleNotification(deps, raw, headers, () => NOW + 10 * 60_000);
    expect(db.recordRejection).toHaveBeenNthCalledWith(1, "mock", "signature_missing");
    expect(db.recordRejection).toHaveBeenNthCalledWith(2, "mock", "timestamp_stale");
    expect(db.applyWebhook).not.toHaveBeenCalled();
  });

  it("refuses an oversized body without reading it", async () => {
    const { db, deps } = setup();
    expect((await handleNotification(deps, "x".repeat(20_000), new Headers(), () => NOW)).status).toBe(401);
    expect(db.recordRejection).toHaveBeenCalledWith("mock", "malformed");
  });

  it("answers the same 401 whatever the reason, so a forger learns nothing", async () => {
    const { deps, provider } = setup({ recordRejection: vi.fn(async () => ok({ alert: true })) });
    const forged = await notify(provider, { badSignature: true });
    const empty = await handleNotification(deps, "{}", new Headers(), () => NOW);
    const bad = await handleNotification(deps, forged.raw, forged.headers, () => NOW);
    expect(bad).toEqual(empty);
  });

  it("asks the aggregator to try again (500) when the database could not record the event", async () => {
    const { deps, provider } = setup({
      applyWebhook: vi.fn(async () => ({ data: null, error: { code: "XX000", message: "down" } })),
    });
    const { raw, headers } = await notify(provider);
    expect((await handleNotification(deps, raw, headers, () => NOW)).status).toBe(500);
  });

  it("plays the whole forged-notification scenario of the mock (ending 08) as a refusal", async () => {
    const { db, deps, delivered, flush } = setup();
    await start(deps, "+24166000008");
    await flush();
    const request = delivered[0]!;
    // The mock signs with a wrong key and the current time: the handler's clock is the test's, so the signature is what fails.
    const result = await handleNotification(deps, await request.text(), request.headers, () => NOW);
    expect(result.status).toBe(401);
    expect(db.applyWebhook).not.toHaveBeenCalled();
  });
});

describe("reconciliation (every 10 minutes)", () => {
  const item = (n: number) => ({
    payment_id: `pay-${n}`,
    unique_reference: `ES26010100000000${n}`.slice(0, 18),
    provider: "mock",
    provider_ref: `mock-05-${Math.floor(NOW / 1000)}-abc`,
    amount_fcfa: 5000,
    status: "pending" as const,
    created_at: "2026-12-03T12:00:00Z",
  });

  it("asks about each waiting payment, applies the answer, then expires what is past its time", async () => {
    const { db, deps } = setup({
      toReconcile: vi.fn(async () => ok([item(1), item(2), item(3)])),
      applyStatusCheck: vi.fn(async (input) =>
        ok({ decision: input.reference.endsWith("2") ? "still_pending" : "confirmed", payment_id: "p" }),
      ),
      expirePending: vi.fn(async () => ok(2)),
    });
    const report = await reconcilePayments(deps);
    expect(report).toEqual({ checked: 3, settled: 2, stillPending: 1, mismatches: 0, errors: 0, expired: 2 });
    expect(db.applyStatusCheck).toHaveBeenCalledTimes(3);
    expect(db.applyStatusCheck).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "success", amountFcfa: 5000, currency: "XAF" }),
    );
  });

  it("counts a mismatch apart and keeps going when one payment fails", async () => {
    const { deps } = setup({
      toReconcile: vi.fn(async () => ok([item(1), item(2), item(3)])),
      applyStatusCheck: vi.fn(async (input) => {
        if (input.reference.endsWith("1")) return ok({ decision: "mismatch", payment_id: "p" });
        if (input.reference.endsWith("2")) throw new Error("network");
        return ok({ decision: "failed", payment_id: "p" });
      }),
    });
    expect(await reconcilePayments(deps)).toMatchObject({ checked: 3, mismatches: 1, errors: 1, settled: 1 });
  });

  it("stops and says so, without expiring anything, when the list cannot be read", async () => {
    const { db, deps } = setup({
      toReconcile: vi.fn(async () => ({ data: null, error: { code: "XX000", message: "down" } })),
    });
    await expect(reconcilePayments(deps)).rejects.toBeInstanceOf(AppError);
    expect(db.expirePending).not.toHaveBeenCalled();
  });
});

describe("check now (S08)", () => {
  it("asks the aggregator through the server, at most once every 30 seconds per payment", async () => {
    const { db, deps } = setup({
      applyStatusCheck: vi.fn(async () => ok({ decision: "confirmed", payment_id: "pay-1" })),
    });
    const first = await checkPaymentNow(deps, "pay-1");
    const second = await checkPaymentNow(deps, "pay-1");
    expect(first).toMatchObject({ checked: true });
    expect(second).toEqual({ checked: false, reason: "throttled", status: "pending" });
    expect(db.applyStatusCheck).toHaveBeenCalledTimes(1);
  });

  it("does nothing for a payment that is not waiting, and is blind to somebody else's", async () => {
    const done = setup({
      ownPayment: vi.fn(async () => ok({ ...(await fakeDb().ownPayment("x")).data!, status: "confirmed" as const })),
    });
    expect(await checkPaymentNow(done.deps, "pay-1")).toEqual({
      checked: false,
      reason: "not_pending",
      status: "confirmed",
    });
    const stranger = setup({ ownPayment: vi.fn(async () => ok(null)) });
    expect((await refusedWith(checkPaymentNow(stranger.deps, "pay-1"))).code).toBe("INTROUVABLE");
  });
});
