/**
 * Rate limiting (doc 09 §6.1 and §7.4). Interface + two implementations:
 * - `MemoryRateLimiter` for unit tests only;
 * - `DatabaseRateLimiter` backed by the SQL function `private.rate_limit_consume` (fixed window,
 *   atomic upsert), shared by every server instance.
 *
 * Keys must not contain raw personal data: hash phone numbers before building a key (`hashKey`).
 */
export interface RateRule {
  /** Stable rule name, e.g. "otp_send_phone_15m". */
  name: string;
  limit: number;
  windowSeconds: number;
}

export interface RateDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(rule: RateRule, key: string): Promise<RateDecision>;
}

/** Limits from doc 09 §6.1 / §7.4 (initial values, to calibrate during load tests). */
export const rateRules = {
  otpSendPerPhone15m: { name: "otp_phone_15m", limit: 3, windowSeconds: 15 * 60 },
  otpSendPerPhone24h: { name: "otp_phone_24h", limit: 10, windowSeconds: 24 * 3600 },
  otpSendPerIpHour: { name: "otp_ip_1h", limit: 20, windowSeconds: 3600 },
  otpResendDelay: { name: "otp_resend_60s", limit: 1, windowSeconds: 60 },
  /** 5 attempts, then the number is paused until the 15-minute window ends (the code expires in 10 min). */
  otpVerifyPerPhone: { name: "otp_verify_15m", limit: 5, windowSeconds: 15 * 60 },
  recoveryCodePerAccount: { name: "mfa_recovery_15m", limit: 5, windowSeconds: 15 * 60 },
  staffPasswordPerIp: { name: "staff_password_ip_15m", limit: 20, windowSeconds: 15 * 60 },
  staffPasswordPerEmail: { name: "staff_password_email_15m", limit: 10, windowSeconds: 15 * 60 },
  totpVerifyPerAccount: { name: "totp_verify_15m", limit: 5, windowSeconds: 15 * 60 },
  registrationPerAccountHour: { name: "registration_1h", limit: 10, windowSeconds: 3600 },
  paymentPerPayerHour: { name: "payment_payer_1h", limit: 3, windowSeconds: 3600 },
  paymentPerAccountDay: { name: "payment_account_24h", limit: 10, windowSeconds: 24 * 3600 },
  /** "Check now" on the waiting screen: one question to the aggregator per payment every 30 seconds. */
  paymentCheckPerPayment: { name: "payment_check_30s", limit: 1, windowSeconds: 30 },
  /** Desk search: an agent looks files up one by one; a flood would be somebody listing the participants. */
  deskLookupPerAgentMinute: { name: "desk_lookup_1m", limit: 30, windowSeconds: 60 },
  documentUploadPerAccountHour: { name: "document_upload_1h", limit: 30, windowSeconds: 3600 },
  consoleSearchPerMinute: { name: "console_search_1m", limit: 120, windowSeconds: 60 },
  exportPerAccountHour: { name: "export_1h", limit: 5, windowSeconds: 3600 },
  /** E3: confirmation links (sign-up, resend, change of address): one a minute and 5 an hour per address, 20 per IP. */
  emailLinkDelay: { name: "email_link_60s", limit: 1, windowSeconds: 60 },
  emailLinkPerAddressHour: { name: "email_link_1h", limit: 5, windowSeconds: 3600 },
  emailLinkPerIpHour: { name: "email_link_ip_1h", limit: 20, windowSeconds: 3600 },
} as const satisfies Record<string, RateRule>;

export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  async consume(rule: RateRule, key: string): Promise<RateDecision> {
    const windowMs = rule.windowSeconds * 1000;
    const nowMs = this.now();
    const windowStart = Math.floor(nowMs / windowMs) * windowMs;
    const bucketKey = `${rule.name}:${key}`;
    const bucket = this.buckets.get(bucketKey);
    const current = bucket && bucket.windowStart === windowStart ? bucket : { windowStart, count: 0 };
    current.count += 1;
    this.buckets.set(bucketKey, current);
    const allowed = current.count <= rule.limit;
    return {
      allowed,
      remaining: Math.max(0, rule.limit - current.count),
      retryAfterSeconds: allowed ? 0 : Math.ceil((windowStart + windowMs - nowMs) / 1000),
    };
  }
}

/** Minimal RPC surface so this module does not depend on a concrete Supabase client type. */
export interface RpcClient {
  rpc(
    fn: "rate_limit_consume",
    args: { p_rule: string; p_key: string; p_limit: number; p_window_seconds: number },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

interface RpcRow {
  allowed: boolean;
  remaining: number;
  retry_after_seconds: number;
}

export class DatabaseRateLimiter implements RateLimiter {
  constructor(private readonly client: RpcClient) {}

  async consume(rule: RateRule, key: string): Promise<RateDecision> {
    const { data, error } = await this.client.rpc("rate_limit_consume", {
      p_rule: rule.name,
      p_key: key,
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });
    // Fail closed (doc 09 §1.3): if the limiter is unavailable, refuse.
    if (error || !Array.isArray(data) || data.length === 0) {
      return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
    }
    const row = data[0] as RpcRow;
    return { allowed: row.allowed, remaining: row.remaining, retryAfterSeconds: row.retry_after_seconds };
  }
}

/** SHA-256 hex of a key (e.g. a phone number) with a server-side pepper, so limiter rows hold no personal data. */
export async function hashKey(value: string, pepper: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${pepper}:${value}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
