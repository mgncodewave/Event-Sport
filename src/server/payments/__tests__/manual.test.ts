import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { declareManualPayment, reviewManualPayment } from "../manual";
import { checkProof, PROOF_MAX_BYTES, type ProofStore } from "../proofs";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PDF = new TextEncoder().encode("%PDF-1.7 ...");

function fakeStore() {
  const files = new Map<string, Uint8Array>();
  const store: ProofStore = {
    async ensureBucket() {},
    async upload(path, bytes) {
      files.set(path, bytes);
    },
    async remove(path) {
      files.delete(path);
    },
    async signedUrl() {
      return "https://example.test/signed";
    },
  };
  return { store, files };
}

function fakeDb(row: { ok: boolean; code: string; payment_id?: string | null }, errorCode?: string) {
  const calls: { fn: string; args: unknown }[] = [];
  const supabase = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return errorCode
        ? { data: null, error: { code: errorCode } }
        : { data: [{ payment_id: null, ...row }], error: null };
    },
  } as unknown as SupabaseClient<Database>;
  return { supabase, calls };
}

const input = {
  registrationId: "11111111-1111-4111-8111-111111111111",
  operator: "airtel" as const,
  transactionId: "MP2612ABC123",
  payerMasked: null,
};

describe("proof check", () => {
  it("accepts a photo or a PDF by its first bytes, never by its name", () => {
    expect(checkProof(PNG)).toMatchObject({ ext: "png" });
    expect(checkProof(JPEG)).toMatchObject({ ext: "jpg" });
    expect(checkProof(PDF)).toMatchObject({ ext: "pdf" });
    expect(checkProof(new TextEncoder().encode("<script>alert(1)</script>"))).toBe("bad_type");
    expect(checkProof(new Uint8Array(0))).toBe("bad_type");
    expect(checkProof(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("bad_type"); // webp
  });
  it("refuses a file over 5 MB", () => {
    const big = new Uint8Array(PROOF_MAX_BYTES + 1);
    big.set(PNG);
    expect(checkProof(big)).toBe("too_big");
  });
});

describe("declareManualPayment", () => {
  it("stores the proof under the file's folder and passes its path, never an amount", async () => {
    const { store, files } = fakeStore();
    const { supabase, calls } = fakeDb({ ok: true, code: "OK", payment_id: "p1" });
    const result = await declareManualPayment({ supabase, store }, { ...input, proof: PNG });
    expect(result).toEqual({ ok: true, code: "OK", paymentId: "p1" });
    const args = calls[0]!.args as Record<string, unknown>;
    expect(String(args.p_proof_path)).toMatch(new RegExp(`^${input.registrationId}/[0-9a-f-]+\\.png$`));
    expect(Object.keys(args).some((k) => k.includes("amount"))).toBe(false);
    expect(files.size).toBe(1);
  });
  it("removes the stored proof when the database refuses the declaration", async () => {
    const { store, files } = fakeStore();
    const { supabase } = fakeDb({ ok: false, code: "TRANSACTION_DEJA_UTILISEE" });
    const result = await declareManualPayment({ supabase, store }, { ...input, proof: JPEG });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("TRANSACTION_DEJA_UTILISEE");
    expect(files.size).toBe(0);
  });
  it("refuses a fake photo before anything is stored or sent", async () => {
    const { store, files } = fakeStore();
    const { supabase, calls } = fakeDb({ ok: true, code: "OK" });
    await expect(
      declareManualPayment({ supabase, store }, { ...input, proof: new TextEncoder().encode("not an image") }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(files.size).toBe(0);
    expect(calls).toHaveLength(0);
  });
  it("works without a proof", async () => {
    const { store, files } = fakeStore();
    const { supabase, calls } = fakeDb({ ok: true, code: "OK", payment_id: "p2" });
    await declareManualPayment({ supabase, store }, { ...input, proof: null });
    expect(files.size).toBe(0);
    expect((calls[0]!.args as Record<string, unknown>).p_proof_path).toBeUndefined();
  });
});

describe("reviewManualPayment", () => {
  it("returns the database's answer and maps a forbidden role to INTERDIT", async () => {
    const ok = fakeDb({ ok: true, code: "OK" });
    expect(await reviewManualPayment(ok.supabase, { paymentId: "p", decision: "confirm", note: null })).toEqual({
      ok: true,
      code: "OK",
    });
    const refused = fakeDb({ ok: false, code: "OK" }, "42501");
    await expect(
      reviewManualPayment(refused.supabase, { paymentId: "p", decision: "confirm", note: null }),
    ).rejects.toMatchObject({ code: "INTERDIT" });
    const self = fakeDb({ ok: false, code: "AUTO_VALIDATION_INTERDITE" });
    expect(await reviewManualPayment(self.supabase, { paymentId: "p", decision: "confirm", note: null })).toEqual({
      ok: false,
      code: "AUTO_VALIDATION_INTERDITE",
    });
  });
});
