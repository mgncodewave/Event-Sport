import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentView } from "@/features/payments/types";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

const COLUMNS = "id, status, amount_fcfa, expires_at, payer_masked";

async function receiptNumberOf(client: Client, paymentId: string): Promise<number | null> {
  const { data } = await client.from("receipts").select("number").eq("payment_id", paymentId).maybeSingle();
  return data?.number ?? null;
}

function view(
  row: {
    id: string;
    status: PaymentView["status"];
    amount_fcfa: number;
    expires_at: string | null;
    payer_masked: string | null;
  },
  receiptNumber: number | null,
): PaymentView {
  return {
    id: row.id,
    status: row.status,
    amountFcfa: row.amount_fcfa,
    expiresAt: row.expires_at,
    payerMasked: row.payer_masked,
    receiptNumber,
  };
}

/** One payment of the signed-in account (row security: the owner's, and nobody else's). */
export async function loadPaymentView(client: Client, paymentId: string): Promise<PaymentView | null> {
  const { data } = await client.from("payments").select(COLUMNS).eq("id", paymentId).maybeSingle();
  if (!data) return null;
  return view(data, data.status === "confirmed" ? await receiptNumberOf(client, data.id) : null);
}

/** The latest Mobile Money payment of a file, to show where the participant left off. */
export async function loadCurrentPayment(client: Client, registrationId: string): Promise<PaymentView | null> {
  const { data } = await client
    .from("payments")
    .select(COLUMNS)
    .eq("registration_id", registrationId)
    .eq("mode", "mobile_money")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return view(data, data.status === "confirmed" ? await receiptNumberOf(client, data.id) : null);
}

/** The receipt number of a paid file, for its owner (row security: their own receipts only); null while nothing was paid. */
export async function loadReceiptNumber(client: Client, registrationId: string): Promise<number | null> {
  const { data } = await client
    .from("receipts")
    .select("number")
    .eq("registration_id", registrationId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.number ?? null;
}
