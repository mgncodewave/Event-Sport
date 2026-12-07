import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { PaymentOperator, WebhookRejectionReason } from "./provider";

export type DbError = { code?: string; message: string };
export type DbResult<T> = { data: T | null; error: DbError | null };

type Client = SupabaseClient<Database>;
type Row<T extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][T]["Returns"] extends (infer R)[] ? R : never;
type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];

/** What a participant may read of their own payment: no payer number, no aggregator detail. */
export type OwnPayment = Pick<
  PaymentRow,
  | "id"
  | "registration_id"
  | "status"
  | "mode"
  | "operator"
  | "amount_fcfa"
  | "expires_at"
  | "confirmed_at"
  | "late"
  | "failure_code"
  | "payer_masked"
  | "unique_reference"
  | "provider_ref"
  | "created_at"
>;

/**
 * The database calls of the payment module, behind small functions so that the flows can be tested with a fake.
 * "User" calls run as the signed-in account (the database checks who they are); "admin" calls use the service key and
 * are only made by the notification route, the reconciliation or a flow that has done its own checks first.
 */
export interface PaymentsDb {
  createPayment(input: {
    registrationId: string;
    operator: PaymentOperator;
    payerMasked: string;
    provider: string;
  }): Promise<DbResult<Row<"create_payment">>>;
  confirmFree(registrationId: string): Promise<DbResult<Row<"confirm_free_registration">>>;
  recordCash(registrationId: string): Promise<DbResult<Row<"record_cash_payment">>>;
  ownPayment(paymentId: string): Promise<DbResult<OwnPayment>>;
  recordInitiation(input: {
    paymentId: string;
    providerRef: string | null;
    failed: boolean;
    failureCode: string | null;
    raw: Json;
  }): Promise<DbResult<null>>;
  applyWebhook(input: {
    provider: string;
    eventId: string;
    reference: string;
    outcome: "success" | "failed";
    amountFcfa: number;
    currency: string;
    providerRef: string | null;
    payload: Json;
  }): Promise<DbResult<Row<"apply_webhook_event">>>;
  applyStatusCheck(input: {
    reference: string;
    outcome: "success" | "failed" | "pending";
    amountFcfa: number | null;
    currency: string | null;
    providerRef: string | null;
    raw: Json;
  }): Promise<DbResult<Row<"apply_status_check">>>;
  toReconcile(limit: number): Promise<DbResult<Row<"payments_to_reconcile">[]>>;
  expirePending(): Promise<DbResult<number>>;
  recordRejection(provider: string, reason: WebhookRejectionReason): Promise<DbResult<Row<"record_webhook_rejection">>>;
}

const first = <T>(result: { data: T[] | null; error: DbError | null }): DbResult<T> => ({
  data: result.data?.[0] ?? null,
  error: result.error,
});

export function paymentsDb(user: Client, admin: Client = createSupabaseAdminClient()): PaymentsDb {
  return {
    async createPayment(input) {
      return first(
        await user.rpc("create_payment", {
          p_registration_id: input.registrationId,
          p_operator: input.operator,
          p_payer_masked: input.payerMasked,
          p_provider: input.provider,
        }),
      );
    },
    async confirmFree(registrationId) {
      return first(await user.rpc("confirm_free_registration", { p_registration_id: registrationId }));
    },
    async recordCash(registrationId) {
      return first(await user.rpc("record_cash_payment", { p_registration_id: registrationId }));
    },
    async ownPayment(paymentId) {
      const result = await user
        .from("payments")
        .select(
          "id, registration_id, status, mode, operator, amount_fcfa, expires_at, confirmed_at, late, failure_code, payer_masked, unique_reference, provider_ref, created_at",
        )
        .eq("id", paymentId)
        .maybeSingle();
      return { data: result.data, error: result.error };
    },
    async recordInitiation(input) {
      const result = await admin.rpc("record_payment_initiation", {
        p_payment_id: input.paymentId,
        p_provider_ref: input.providerRef,
        p_failed: input.failed,
        p_failure_code: input.failureCode,
        p_raw: input.raw,
      });
      return { data: null, error: result.error };
    },
    async applyWebhook(input) {
      return first(
        await admin.rpc("apply_webhook_event", {
          p_provider: input.provider,
          p_event_id: input.eventId,
          p_reference: input.reference,
          p_outcome: input.outcome,
          p_amount: input.amountFcfa,
          p_currency: input.currency,
          p_provider_ref: input.providerRef,
          p_payload: input.payload,
        }),
      );
    },
    async applyStatusCheck(input) {
      return first(
        await admin.rpc("apply_status_check", {
          p_reference: input.reference,
          p_outcome: input.outcome,
          p_amount: input.amountFcfa,
          p_currency: input.currency,
          p_provider_ref: input.providerRef,
          p_raw: input.raw,
        }),
      );
    },
    async toReconcile(limit) {
      return admin.rpc("payments_to_reconcile", { p_limit: limit });
    },
    async expirePending() {
      return admin.rpc("expire_pending_payments");
    },
    async recordRejection(provider, reason) {
      return first(await admin.rpc("record_webhook_rejection", { p_provider: provider, p_reason: reason }));
    },
  };
}
