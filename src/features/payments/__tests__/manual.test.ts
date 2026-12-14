import { describe, expect, it } from "vitest";
import {
  declareSchema,
  localFromDate,
  manualStage,
  normaliseTransactionId,
  paidAtFromLocal,
  verifySchema,
  type ManualPaymentView,
} from "../manual";
import { receiptFromRow } from "../verifiable-receipt";

const view = (over: Partial<ManualPaymentView> = {}): ManualPaymentView => ({
  id: "p",
  status: "awaiting_payment",
  amountFcfa: 5000,
  reference: "ES-2026-7K3QF9",
  deadline: "2026-12-20T10:00:00Z",
  operator: null,
  transactionId: null,
  decisionNote: null,
  declarationCount: 0,
  ...over,
});
const before = new Date("2026-12-19T10:00:00Z");
const after = new Date("2026-12-21T10:00:00Z");

describe("manual payment state shown to the participant", () => {
  it("follows the stored status while the deadline runs", () => {
    expect(manualStage(view(), before)).toBe("awaiting");
    expect(manualStage(view({ status: "declared" }), before)).toBe("declared");
    expect(manualStage(view({ status: "needs_info" }), before)).toBe("needs_info");
    expect(manualStage(view({ status: "rejected" }), before)).toBe("rejected");
    expect(manualStage(view({ status: "confirmed" }), before)).toBe("confirmed");
  });
  it("computes expiry from the deadline, except for a declared payment (the seat is kept while it is checked)", () => {
    expect(manualStage(view(), after)).toBe("expired");
    expect(manualStage(view({ status: "rejected" }), after)).toBe("expired");
    expect(manualStage(view({ status: "declared" }), after)).toBe("declared");
  });
});

describe("declaration fields", () => {
  it("normalises the transaction id (spaces, case)", () => {
    expect(normaliseTransactionId(" tx 12ab.9 ")).toBe("TX12AB.9");
  });
  it("reads the typed date in Libreville time (UTC+1)", () => {
    expect(paidAtFromLocal("2026-12-16T14:05")?.toISOString()).toBe("2026-12-16T13:05:00.000Z");
    expect(paidAtFromLocal("16/12/2026 14:05")).toBeNull();
    expect(localFromDate(new Date("2026-12-16T13:05:00Z"))).toBe("2026-12-16T14:05");
  });
  it("accepts a sound declaration and refuses a junk transaction id", () => {
    const base = {
      paymentId: "6f1c1a52-6c5e-4b0e-9d7a-1f6a1d2c3b4a",
      operator: "airtel",
      senderPhone: "77 12 34 56",
      transactionId: "tx123456",
      paidAt: "2026-12-16T14:05",
    } as const;
    expect(declareSchema.parse(base).transactionId).toBe("TX123456");
    expect(declareSchema.safeParse({ ...base, transactionId: "<script>" }).success).toBe(false);
    expect(declareSchema.safeParse({ ...base, operator: "orange" }).success).toBe(false);
  });
});

describe("organizer decision", () => {
  const ids = { eventId: "6f1c1a52-6c5e-4b0e-9d7a-1f6a1d2c3b4a", paymentId: "7f1c1a52-6c5e-4b0e-9d7a-1f6a1d2c3b4a" };
  it("needs an amount to confirm and a reason to refuse", () => {
    expect(verifySchema.safeParse({ ...ids, decision: "confirm" }).success).toBe(false);
    expect(verifySchema.safeParse({ ...ids, decision: "confirm", received: "5000" }).success).toBe(true);
    expect(verifySchema.safeParse({ ...ids, decision: "reject", note: "non" }).success).toBe(false);
    expect(verifySchema.safeParse({ ...ids, decision: "needs_info", note: "Envoie la capture" }).success).toBe(true);
  });
});

describe("receipt from its stored row", () => {
  it("reads the frozen labels and ignores unknown fields", () => {
    const receipt = receiptFromRow(
      {
        id: "r",
        number: 7,
        amount_fcfa: 3000,
        issued_at: "2026-12-16T13:05:00Z",
        verification_code: "ABCDEFGHJKMN",
        status: "issued",
        voided_at: null,
        void_reason: null,
        snapshot: { participant: "Exemple Joueur", event: "Exemple", mode: "manual", operator: "moov", evil: 1 },
      },
      "https://exemple.test/verifier-recu/ABCDEFGHJKMN",
    );
    expect(receipt).toMatchObject({ participant: "Exemple Joueur", mode: "manual", operator: "moov", category: null });
  });
});
