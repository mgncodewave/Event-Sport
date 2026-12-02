/**
 * Structured logger. Rule (CLAUDE.md): never log personal data, login codes, tokens or document content.
 * Context keys that look sensitive are redacted defensively.
 */
type Level = "info" | "warn" | "error";
type Context = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE_KEY = /phone|msisdn|email|name|nom|code|otp|token|secret|password|pin|birth|naissance|key/i;

export function redact(context: Context = {}): Context {
  const out: Context = {};
  for (const [key, value] of Object.entries(context)) {
    out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : value;
  }
  return out;
}

function write(level: Level, event: string, context?: Context) {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...redact(context) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, context?: Context) => write("info", event, context),
  warn: (event: string, context?: Context) => write("warn", event, context),
  error: (event: string, context?: Context) => write("error", event, context),
};
