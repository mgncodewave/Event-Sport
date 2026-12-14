import { describe, expect, it } from "vitest";
import {
  ADMIN_VIEWS,
  deskCode,
  isGapAlert,
  needsDoubleValidation,
  parseFinanceView,
  refundActions,
  totalsOf,
  validSettings,
  verifyReason,
  type PaymentLike,
  type RefundLike,
} from "../finance-rules";

const NOW = new Date("2026-12-10T10:00:00Z");
const payment = (over: Partial<PaymentLike>): PaymentLike => ({
  mode: "mobile_money",
  status: "pending",
  expires_at: "2026-12-10T10:15:00Z",
  amount_fcfa: 5000,
  received_amount_fcfa: null,
  ...over,
});

describe("deskCode", () => {
  it("takes the last 8 hexadecimal characters of the file's identifier, in capitals", () => {
    expect(deskCode("0b7c2f4e-1a2b-4c3d-8e9f-1234abcd5678")).toBe("ABCD5678");
  });
});

describe("parseFinanceView", () => {
  const all = ["paiements", "a-verifier", "remboursements", "caisses", "reglages"] as const;
  it("accepts a known and allowed view", () => {
    expect(parseFinanceView("remboursements", all)).toBe("remboursements");
  });
  it("falls back to the first allowed view for an unknown or forbidden value", () => {
    expect(parseFinanceView("nimporte", all)).toBe("paiements");
    expect(parseFinanceView("paiements", ["caisses", "reglages"])).toBe("caisses");
    expect(parseFinanceView(undefined, ["caisses", "reglages"])).toBe("caisses");
  });
  it("reads the first value when the parameter is repeated", () => {
    expect(parseFinanceView(["reglages", "caisses"], all)).toBe("reglages");
  });
  it("gives a platform admin the payments list but none of the Finance queues", () => {
    expect(parseFinanceView(undefined, ADMIN_VIEWS)).toBe("paiements");
    expect(parseFinanceView("remboursements", ADMIN_VIEWS)).toBe("paiements");
    expect(parseFinanceView("a-verifier", ADMIN_VIEWS)).toBe("paiements");
  });
});

describe("verifyReason", () => {
  it("flags an amount that differs", () => {
    expect(verifyReason(payment({ status: "mismatch" }), NOW)).toBe("mismatch");
  });
  it("flags a payment that expired without an answer", () => {
    expect(verifyReason(payment({ status: "expired" }), NOW)).toBe("expired");
  });
  it("flags a pending payment only once its deadline has passed", () => {
    expect(verifyReason(payment({}), NOW)).toBeNull();
    expect(verifyReason(payment({ expires_at: "2026-12-10T09:59:00Z" }), NOW)).toBe("pending");
  });
  it("never flags cash, free or settled payments", () => {
    expect(verifyReason(payment({ mode: "cash", status: "mismatch" }), NOW)).toBeNull();
    expect(verifyReason(payment({ status: "confirmed" }), NOW)).toBeNull();
    expect(verifyReason(payment({ status: "failed" }), NOW)).toBeNull();
  });
});

describe("refundActions", () => {
  const refund = (over: Partial<RefundLike>): RefundLike => ({
    status: "requested",
    amount_fcfa: 10000,
    requested_by: "asker",
    first_approver: null,
    ...over,
  });
  it("lets somebody else approve or reject a new request", () => {
    expect(refundActions(refund({}), "other")).toEqual(["approve", "reject"]);
  });
  it("never offers the requester to approve their own request", () => {
    expect(refundActions(refund({}), "asker")).toEqual(["reject"]);
  });
  it("asks the second approval from a person other than the first approver and the requester", () => {
    const waiting = refund({ status: "awaiting_second", first_approver: "first" });
    expect(refundActions(waiting, "first")).toEqual(["reject"]);
    expect(refundActions(waiting, "asker")).toEqual(["reject"]);
    expect(refundActions(waiting, "third")).toEqual(["approve", "reject"]);
  });
  it("only records the transfer once approved, and offers nothing once closed", () => {
    expect(refundActions(refund({ status: "approved" }), "anyone")).toEqual(["markPaid"]);
    expect(refundActions(refund({ status: "refunded" }), "anyone")).toEqual([]);
    expect(refundActions(refund({ status: "rejected" }), "anyone")).toEqual([]);
  });
});

describe("thresholds", () => {
  it("needs two people strictly above the threshold", () => {
    expect(needsDoubleValidation(25000, 25000)).toBe(false);
    expect(needsDoubleValidation(25001, 25000)).toBe(true);
  });
  it("alerts from the threshold, in both directions", () => {
    expect(isGapAlert(-1000, 1000)).toBe(true);
    expect(isGapAlert(999, 1000)).toBe(false);
    expect(isGapAlert(1, 0)).toBe(true);
    expect(isGapAlert(0, 0)).toBe(false);
  });
});

describe("totalsOf", () => {
  it("adds only confirmed money, split by mode, using what was really received", () => {
    const totals = totalsOf([
      payment({ status: "confirmed", amount_fcfa: 5000 }),
      payment({ status: "confirmed", mode: "cash", amount_fcfa: 3000 }),
      payment({ status: "confirmed", amount_fcfa: 5000, received_amount_fcfa: 4000 }),
      payment({ status: "pending", amount_fcfa: 9000 }),
      payment({ status: "confirmed", mode: "free", amount_fcfa: 0 }),
    ]);
    expect(totals).toEqual({ confirmed: 12000, mobile: 9000, cash: 3000 });
  });
});

describe("validSettings", () => {
  it("accepts whole positive amounts with a cap not below the threshold", () => {
    expect(validSettings({ doubleValidation: 25000, dailyCap: 200000, gapAlert: 1000 })).toBe(true);
    expect(validSettings({ doubleValidation: 25000, dailyCap: 20000, gapAlert: 1000 })).toBe(false);
    expect(validSettings({ doubleValidation: 0, dailyCap: 200000, gapAlert: 1000 })).toBe(false);
    expect(validSettings({ doubleValidation: 25000.5, dailyCap: 200000, gapAlert: 1000 })).toBe(false);
  });
});
