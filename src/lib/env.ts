import { z } from "zod";

/**
 * Environment validation (Zod). Two separate schemas:
 * - `publicEnvSchema`: values that may reach the browser (NEXT_PUBLIC_*). Never a secret.
 * - `serverEnvSchema`: server-only values. Importing `serverEnv` from a client component is a bug.
 *
 * Startup fails explicitly when a required variable is missing (see `instrumentation.ts`).
 */

const providerMock = z.enum(["mock"]);

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  /** Google Analytics 4 measurement ID ("G-XXXXXXX"), optional: without it, no analytics code exists on the page. */
  NEXT_PUBLIC_GA_MEASUREMENT_ID: z
    .string()
    .regex(/^G-[A-Z0-9]{4,16}$/, "format G-XXXXXXX")
    .optional(),
});

export const serverEnvSchema = z.object({
  APP_ENV: z.enum(["local", "test", "staging", "production"]),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Providers are chosen by configuration only. Only `mock` exists until contracts are signed (D-002). */
  PAYMENT_PROVIDER: providerMock,
  SMS_PROVIDER: z.enum(["console", "mock"]),
  /** "brevo": real sending through the Brevo HTTP API (D-115). */
  EMAIL_PROVIDER: z.enum(["console", "mock", "brevo"]),
  /** Brevo API key (transactional e-mails), required with EMAIL_PROVIDER=brevo. Server only. */
  BREVO_API_KEY: z.string().min(20).optional(),
  /** Sending address verified at the provider (domain to be confirmed, D-115). */
  EMAIL_FROM_ADDRESS: z.email().optional(),
  /** Shared secret protecting /api/cron/* routes. */
  CRON_SECRET: z.string().min(32),
  /** Comma-separated allowed calling codes, e.g. "241,33". */
  SMS_ALLOWED_COUNTRY_CODES: z
    .string()
    .regex(/^\d{1,3}(,\d{1,3})*$/)
    .default("241"),
  SMS_DAILY_BUDGET: z.coerce.number().int().positive().default(500),
  /** Pepper used to hash rate-limit keys (phone numbers, IPs) so stored keys hold no personal data. */
  RATE_LIMIT_PEPPER: z.string().min(32),
  /** Secret shared with Supabase Auth for the Send SMS hook (Standard Webhooks), format "v1,whsec_<base64>". */
  SEND_SMS_HOOK_SECRET: z.string().regex(/^v1,whsec_[A-Za-z0-9+/=]{24,}$/, "format v1,whsec_<base64>"),
  /** Signs the staff activity cookie used for inactivity timeouts (doc 09 §6.3). */
  SESSION_ACTIVITY_SECRET: z.string().min(32),
  /** Signs the 5-minute links to open a document (P06). Optional off production: a key is then derived from the one above. */
  DOCUMENT_LINK_SECRET: z.string().min(32).optional(),
  /** Signs the notifications of the payment provider (HMAC). Optional off production: a key is then derived from SESSION_ACTIVITY_SECRET. */
  PAYMENT_WEBHOOK_SECRET: z.string().min(32).optional(),
  /** Ed25519 private key (32 bytes, base64url) that signs the tickets (P08). Required in production; off production a key is derived. Never reaches the browser. */
  TICKET_SIGNING_KEY: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/, "32 bytes in base64url (43 characters), see scripts/gen-ticket-keys.ts")
    .optional(),
  /** Identifier of the signing key, written in every ticket (rotation, doc 09 §9.3). */
  TICKET_KEY_ID: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,16}$/)
    .default("k1"),
  /** Public keys accepted to verify a ticket, `kid:base64url,kid:base64url`: two of them during a rotation. The signing key's own public key is always accepted. */
  TICKET_PUBLIC_KEYS: z.string().max(2000).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment configuration:\n- ${issues.join("\n- ")}`);
    this.name = "EnvError";
  }
}

function format(error: z.ZodError): string[] {
  // Only variable names and the reason, never the value (it may be a secret).
  return error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: source.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: source.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_GA_MEASUREMENT_ID: source.NEXT_PUBLIC_GA_MEASUREMENT_ID || undefined,
  });
  if (!result.success) throw new EnvError(format(result.error));
  return result.data;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) throw new EnvError(format(result.error));
  const data = result.data;
  if (data.APP_ENV === "production" && (data.SMS_PROVIDER === "console" || data.EMAIL_PROVIDER === "console")) {
    throw new EnvError(["SMS_PROVIDER/EMAIL_PROVIDER: 'console' is forbidden in production"]);
  }
  if (data.EMAIL_PROVIDER === "brevo" && (!data.BREVO_API_KEY || !data.EMAIL_FROM_ADDRESS)) {
    throw new EnvError(["BREVO_API_KEY/EMAIL_FROM_ADDRESS: required with EMAIL_PROVIDER=brevo"]);
  }
  if (data.APP_ENV === "production" && !data.DOCUMENT_LINK_SECRET) {
    throw new EnvError(["DOCUMENT_LINK_SECRET: required in production (its own secret, 32 characters at least)"]);
  }
  if (data.APP_ENV === "production" && !data.PAYMENT_WEBHOOK_SECRET) {
    throw new EnvError(["PAYMENT_WEBHOOK_SECRET: required in production (its own secret, 32 characters at least)"]);
  }
  if (data.APP_ENV === "production" && !data.TICKET_SIGNING_KEY) {
    throw new EnvError([
      "TICKET_SIGNING_KEY: required in production (npm run tickets:keys, then keep it in the secret vault)",
    ]);
  }
  return data;
}

let cachedServerEnv: ServerEnv | undefined;

/** Lazily validated server env. Throws EnvError on first access if invalid. */
export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must never be called in the browser");
  }
  cachedServerEnv ??= parseServerEnv(process.env);
  return cachedServerEnv;
}

let cachedPublicEnv: PublicEnv | undefined;

export function publicEnv(): PublicEnv {
  cachedPublicEnv ??= parsePublicEnv({
    // Literal accesses so that Next.js inlines them in the client bundle.
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  });
  return cachedPublicEnv;
}
